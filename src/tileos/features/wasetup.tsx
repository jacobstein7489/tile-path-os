/* (Dec 22, Jacob: "Can we connect WhatsApp already?") Settings → Connections: WhatsApp. What's left to do to connect the
 * company's WhatsApp number (through Telnyx), the address to paste in Telnyx (its secret code in it — the admin only),
 * and whether the keys are in. Numbered, the way the screens are: Telnyx's own words for its menus. */
import * as React from 'react'
import { Check, Copy, MessageCircle, Send } from 'lucide-react'
import { Button, CardHeader, IconCircle, TextArea } from '@/tileos/components/ui/core'
import { Card } from '@/tileos/components/ui/page'
import { SearchSelect } from '@/tileos/components/ui/select'
import { REAL } from '@/tileos/lib/save'
import { toast } from '@/tileos/lib/pop'
import { useStore } from '@/tileos/store'
import { PEOPLE, CREWS, crewInfo, type PersonKey } from '@/tileos/data/model'
import { insidePeople } from './steps-ui'

/** (Dec 23, Jacob: "Could we work on WhatsApp connection? I want to start testing it") try it before the number is
 *  connected: a message typed here goes the same way one from WhatsApp does — on the Inbox from that person, and the
 *  AI makes the to-dos it asks for (one Undo) */
function TryIt() {
  const s = useStore()
  const people = [...insidePeople(s), ...CREWS.filter((k) => PEOPLE[k])]
  const [who, setWho] = React.useState<PersonKey>(people.includes('yakov' as PersonKey) ? ('yakov' as PersonKey) : people[0])
  const [text, setText] = React.useState('')
  const send = () => {
    const v = text.trim()
    if (!v) return
    const phone = s.team.find((m) => m.key === who)?.phone || crewInfo[who]?.phone || ''
    s.commit((st) => { st.notices.unshift({ id: 'wa.try' + Date.now().toString(36), text: 'A WhatsApp message', when: 'Just now', kind: 'field', unread: true, wa: { from: phone, name: PEOPLE[who]?.name || who, body: v } }) }, 'Sent the way WhatsApp sends it', { sub: 'In a few seconds: on the Inbox, with the to-dos it asks for.', undo: false })
    setText('')
  }
  return (
    <div className="border-t border-line-2 px-6 py-4 max-sm:px-4" data-wa-try>
      <div className="text-[0.9375rem] font-semibold text-ink">Try it now</div>
      <div className="mt-0.5 text-[0.875rem] text-muted">Type a message as if it came on WhatsApp. It goes the same way a real one will.</div>
      <div className="mt-3 flex flex-col gap-2">
        <SearchSelect value={who} onChange={(v) => setWho(v as PersonKey)} search width={320} label="From" options={people.map((k) => ({ key: k, label: PEOPLE[k]?.name || k }))} />
        <TextArea value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder="Like: Need 4 bags of grout at 4 Blinky tomorrow" data-wa-try-text />
        <Button variant="primary" icon={<Send />} disabled={!text.trim()} onClick={send} className="self-start" data-wa-try-send>Send it</Button>
      </div>
    </div>
  )
}

export function WhatsAppCard() {
  const [st, setSt] = React.useState<{ ok: true; url: string; key: boolean; signed: boolean } | { ok: false; why: string } | null>(null)
  React.useEffect(() => { if (REAL.waSetup) void REAL.waSetup().then(setSt).catch((e) => setSt({ ok: false, why: e?.message || 'Couldn’t check' })) }, [])
  const copy = async (url: string) => { try { await navigator.clipboard.writeText(url) } catch { /* no clipboard */ } toast('Copied. Paste it in Telnyx') }
  const keys = st && st.ok ? st.key : false
  return (
    <div data-wa-card><Card pad={false}>
      <CardHeader icon={<IconCircle tone="ok" size={34}><MessageCircle className="h-4 w-4" /></IconCircle>} title="WhatsApp"
        sub="Messages to the company’s WhatsApp number land in the Inbox. The AI makes the to-dos they ask for, and a voice note becomes words." />
      <div className="border-t border-line-2 px-6 py-4 text-[0.9375rem] leading-relaxed text-ink-2 max-sm:px-4">
        {!REAL.cloud ? <p className="text-muted">In the real app (signed in), this is where WhatsApp is connected.</p> : (
          <ol className="flex list-decimal flex-col gap-3 pl-5" data-wa-steps>
            <li>In the Telnyx portal (portal.telnyx.com), open <b>Messaging</b>, then <b>WhatsApp</b>, and click <b>Connect WhatsApp Business Account</b>. Follow Meta’s steps. To keep the number on the phone’s WhatsApp Business app too, pick <b>Coexistence</b>.</li>
            <li>In Telnyx, open <b>Messaging</b>, then <b>Messaging Profiles</b>. Pick your profile, paste this address in <b>Webhook URL</b>, and save. Your WhatsApp number has to be on that same profile.
              {st && st.ok ? (
                <div className="mt-2 flex min-w-0 items-center gap-2">
                  <input readOnly value={st.url} aria-label="The webhook address" onFocus={(e) => e.target.select()} className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-pure px-3 text-[0.8125rem] text-ink-2 outline-none" data-wa-url />
                  <Button size="sm" icon={<Copy />} onClick={() => copy(st.url)}>Copy</Button>
                </div>
              ) : <div className="mt-1 text-[0.875rem] text-muted">{st ? st.why : 'Getting the address'}</div>}
            </li>
            <li>In Telnyx, open <b>Developer Center</b>, then <b>API Keys</b>, and click <b>Create API Key</b>. Then in Lovable, ask: <b>“Add a secret named TELNYX_API_KEY.”</b> Paste the key when it asks.
              <span className={keys ? 'ml-2 inline-flex items-center gap-1 font-semibold text-ok-700' : 'ml-2 text-muted'} data-wa-key={keys ? '1' : '0'}>{keys ? <><Check className="h-4 w-4" />In</> : 'Not in yet'}</span>
            </li>
            <li>Send a WhatsApp message to the number. It shows in the Inbox in a few seconds.</li>
          </ol>
        )}
      </div>
      {REAL.cloud && REAL.admin && <TryIt />}
    </Card></div>
  )
}
