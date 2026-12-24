/* (Dec 22, Jacob: "Can we connect WhatsApp already?") Settings → Connections: WhatsApp. What's left to do to connect the
 * company's WhatsApp number (through Telnyx), the address to paste in Telnyx (its secret code in it — the admin only),
 * and whether the keys are in. Numbered, the way the screens are: Telnyx's own words for its menus. */
import * as React from 'react'
import { Check, Copy, Link2, MessageCircle, Send } from 'lucide-react'
import { Button, CardHeader, IconCircle, TextArea } from '@/tileos/components/ui/core'
import { Card } from '@/tileos/components/ui/page'
import { SearchSelect } from '@/tileos/components/ui/select'
import { REAL } from '@/tileos/lib/save'
import { toast } from '@/tileos/lib/pop'
import { useStore } from '@/tileos/store'
import { PEOPLE, CREWS, crewInfo, type PersonKey } from '@/tileos/data/model'
import { insidePeople } from './steps-ui'
import { WaFormsSection } from './waforms-ui'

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

/** (Dec 23) a phone number the way people read it: +17328893335 → (732) 889-3335 */
const readable = (p: string) => { const d = p.replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? `(${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7)}` : p }

export function WhatsAppCard() {
  const [st, setSt] = React.useState<{ ok: true; url: string; key: boolean; signed: boolean } | { ok: false; why: string } | null>(null)
  const [con, setCon] = React.useState<Awaited<ReturnType<NonNullable<typeof REAL.waConnect>>> | 'busy' | null>(null)
  React.useEffect(() => { if (REAL.waSetup) void REAL.waSetup().then(setSt).catch((e) => setSt({ ok: false, why: e?.message || 'Couldn’t check' })) }, [])
  const copy = async (url: string) => { try { await navigator.clipboard.writeText(url) } catch { /* no clipboard */ } toast('Copied. Paste it in Telnyx') }
  const keys = st && st.ok ? st.key : false
  const connect = () => {
    if (!REAL.waConnect || con === 'busy') return
    setCon('busy')
    void REAL.waConnect().then(setCon).catch((e) => setCon({ ok: false, why: e?.message || 'Couldn’t reach Tile OS’s server' }))
  }
  return (
    <div data-wa-card><Card pad={false}>
      <CardHeader icon={<IconCircle tone="ok" size={34}><MessageCircle className="h-4 w-4" /></IconCircle>} title="WhatsApp"
        sub="Messages to the company’s WhatsApp number land in the Inbox. The AI makes the to-dos they ask for, and a voice note becomes words." />
      <div className="border-t border-line-2 px-6 py-4 text-[0.9375rem] leading-relaxed text-ink-2 max-sm:px-4">
        {!REAL.cloud ? <p className="text-muted">In the real app (signed in), this is where WhatsApp is connected.</p> : (
          /* (Dec 23) the way Telnyx's screens are today: the account at Paid (a trial can't use WhatsApp), the number
             through Meta's steps, the key — then Connect does the rest (no address to paste) */
          <ol className="flex list-decimal flex-col gap-3 pl-5" data-wa-steps>
            <li>Telnyx account at <b>Paid</b> level (a trial account can’t use WhatsApp): portal.telnyx.com/#/account/account-levels.</li>
            <li>In Telnyx, open <b>Messaging</b>, then <b>WhatsApp</b>, and click <b>Connect WhatsApp Business</b>. Follow Meta’s steps with the office number. If it has the WhatsApp Business app, pick the option to keep using the app.</li>
            <li>In Telnyx, click your name at the top right, then <b>API Keys</b>, then <b>Create API Key</b>. In Lovable, ask: <b>“Add a secret named TELNYX_API_KEY”</b> and paste it.
              <span className={keys ? 'ml-2 inline-flex items-center gap-1 font-semibold text-ok-700' : 'ml-2 text-muted'} data-wa-key={keys ? '1' : '0'}>{keys ? <><Check className="h-4 w-4" />In</> : 'Not in yet'}</span>
            </li>
            <li>Press <b>Connect</b>. Tile OS sets up Telnyx by itself.
              <div className="mt-2 flex flex-col gap-2">
                <Button variant="primary" icon={<Link2 />} onClick={connect} disabled={con === 'busy'} className="self-start" data-wa-connect>{con === 'busy' ? 'Connecting…' : con?.ok ? 'Connect again' : 'Connect'}</Button>
                {con && con !== 'busy' && (con.ok ? (
                  <div className="flex flex-col gap-1" data-wa-connected>
                    {con.numbers.map((n) => (
                      <div key={n.phone} className="flex flex-col">
                        <span className={n.linked ? 'inline-flex items-center gap-1.5 font-semibold text-ok-700' : 'text-bad-700'}>{n.linked ? <Check className="h-4 w-4" /> : null}{readable(n.phone)}{n.linked ? ' is connected' : ' didn’t connect. Press Connect again.'}</span>
                        {/* (Dec 23) the number kept on the phone's app: WhatsApp still finishing its side — say so, plainly */}
                        {n.linked && /pending|onboarding|sync/.test(n.state) && <span className="text-[0.875rem] text-muted" data-wa-finishing>WhatsApp is still finishing its side. Try a message in a few minutes.</span>}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col gap-2" data-wa-connect-error>
                    <div className="text-bad-700">{con.why}</div>
                    {/* the way by hand, only if Connect can't: the address for the profile's Webhook URL */}
                    {st && st.ok && (
                      <div className="flex min-w-0 items-center gap-2">
                        <input readOnly value={st.url} aria-label="The webhook address" onFocus={(e) => e.target.select()} className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-pure px-3 text-[0.8125rem] text-ink-2 outline-none" data-wa-url />
                        <Button size="sm" icon={<Copy />} onClick={() => copy(st.url)}>Copy</Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </li>
            <li>Text the number from your phone. It shows in the Inbox in a few seconds.</li>
          </ol>
        )}
      </div>
      {REAL.cloud && <WaFormsSection />}
      {REAL.cloud && REAL.admin && <TryIt />}
    </Card></div>
  )
}
