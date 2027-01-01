/* Settings, Connections: WhatsApp.
 * (Dec 31, 8:08) No "Send to Meta for approval" any more: it's what closed the number (lib/wahand).
 * (Dec 29, 16:57, Jacob, with a picture of it: "need me to do something here? and can you clean this page a bit") It was the whole
 * setup, every message Meta looks at and a box to try it, all open at once. Now it says where it stands in one line, and what's his to
 * decide: who gets a message, and what goes out by itself. The rest is there when it's asked for (···). Not connected yet: the steps,
 * and nothing else */
import * as React from 'react'
import { Check, ChevronDown, Copy, FlaskConical, Link2, ListChecks, MessageCircle, MoreHorizontal, Send } from 'lucide-react'
import { Avatar, Button, ROUND_BTN, TextArea } from '@/tileos/components/ui/core'
import { Card } from '@/tileos/components/ui/page'
import { Menu, MenuItem, MenuSep, Modal } from '@/tileos/components/ui/overlay'
import { SearchSelect } from '@/tileos/components/ui/select'
import { cn } from '@/tileos/lib/utils'
import { REAL } from '@/tileos/lib/save'
import { toast } from '@/tileos/lib/pop'
import { useStore, type Store } from '@/tileos/store'
import { TODAY, addDays, md } from '@/tileos/lib/today'
import { PEOPLE, CREWS, crewInfo, type PersonKey } from '@/tileos/data/model'
import { WA_FORMS, formWords, type WaAuto, type WaFormKey } from '@/lib/waforms'
import { TOPICS, whoGets, type WaWho } from '@/lib/wasort'
import { insidePeople } from './steps-ui'
import { Switch } from './automations'
import { loadForms, setWaAuto, STATUS, useWaForms } from './waforms-ui'
import { officePhone, phoneShown } from './wachat'
import { useHand } from './ownwa'
import { formsOff } from '@/lib/wahand'
import { askSure } from '@/tileos/components/ui/sure'
import { phoneOf } from './mytasks'
import { ten } from './jobchat'

type Con = Awaited<ReturnType<NonNullable<typeof REAL.waConnect>>>
type Setup = Awaited<ReturnType<NonNullable<typeof REAL.waSetup>>> | null
const LINE = 'flex min-h-14 items-center gap-4 border-t border-line-2 px-6 py-2 max-sm:px-4'
const NAME = 'min-w-0 flex-1 text-[0.9375rem] leading-snug text-ink'
/** what goes out by itself, when it's turned on: in a line each */
const BY_ITSELF: { key: keyof WaAuto; form?: WaFormKey; label: string }[] = [
  { key: 'which', label: 'Someone on two jobs doesn’t say which: ask him' },
  { key: 'night', form: 'night', label: 'The evening before: tell each crew where they are tomorrow' },
  { key: 'photos', form: 'photos', label: '3:30 PM: ask each crew for today’s photos' },
  { key: 'remind', form: 'remind', label: 'Before a visit or a meeting: remind whoever goes' },
  { key: 'happened', form: 'happened', label: 'After it: ask if it happened' },
]

export function WhatsAppCard() {
  const hand = useHand()
  return hand ? <ByHand /> : <Connected />
}
/** (Dec 31) the last thing WhatsApp itself told us: someone wrote, or one of us did on the office's phone. That's how it's known that it's read */
export function lastRead(s: Pick<Store, 'notices'>, now = Date.now()): { when: string; old: boolean } | null {
  const t = s.notices.reduce((n, x) => (x.wa && x.wa.to && x.wa.from && !x.id.startsWith('wa.try') ? Math.max(n, Date.parse(x.wa.at || '') || 0) : n), 0)
  if (!t) return null
  const d = new Date(t), iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, clock = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  return { when: iso === TODAY ? `today, ${clock}` : iso === addDays(TODAY, -1) ? `yesterday, ${clock}` : md(iso), old: now - t > 3 * 86400_000 }
}
/** the way it is: Tile OS writes it, he presses send (lib/wahand). (Dec 31, 8:03, Jacob: "The point is that everything goes to one number… the
 *  system should do things on their own") And the office's number is read: what comes in is in the Inbox, with its to-dos. Answering from
 *  inside Tile OS is turned on here once Meta said yes to the company */
function ByHand() {
  const s = useStore(), last = lastRead(s), phone = officePhone(s), admin = REAL.cloud && !!REAL.admin
  const [st, setSt] = React.useState<Setup>(null), [con, setCon] = React.useState<Con | 'busy' | null>(null), [more, setMore] = React.useState<'' | 'steps' | 'try'>('')
  React.useEffect(() => { if (more === 'steps' && !st && REAL.waSetup) void REAL.waSetup().then(setSt).catch((e) => setSt({ ok: false, why: e?.message || 'Couldn’t check' })) }, [more]) // eslint-disable-line react-hooks/exhaustive-deps
  const connect = () => { if (!REAL.waConnect || con === 'busy') return; setCon('busy'); void REAL.waConnect().then(setCon).catch((e) => setCon({ ok: false, why: e?.message || 'Couldn’t reach Tile OS’s server' })) }
  const soft = () => askSure('Answer from Tile OS?', () => s.commit((x) => { x.rules.waSoft = true }, 'You can answer from Tile OS', { sub: 'Whoever wrote in the last day.', undo: false }), 'Meta has to verify the company first. If WhatsApp doesn’t let one out, it says so, and you send it with one press.', 'Turn it on')
  return (
    <div data-wa-card="hand" data-wa-reads={last ? (last.old ? 'old' : '1') : '0'}><Card pad={false}>
      <div className="flex items-center gap-3 px-6 py-4 max-sm:px-4">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-wash-2 text-ink-2"><MessageCircle className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1"><span className="block text-[0.9375rem] font-semibold text-ink">WhatsApp</span><span className="block text-[0.8125rem] text-muted max-sm:whitespace-nowrap">{last && phone ? phoneShown(phone) : 'You press send. Nothing to set up.'}</span></span>
        {last && (last.old ? <span className="shrink-0 text-right text-[0.84375rem] font-semibold leading-snug text-warn-700 max-sm:max-w-[7.5rem]" data-wa-connected="0">Nothing since {last.when}</span> : <span className="inline-flex shrink-0 items-center gap-1.5 text-[0.84375rem] font-semibold text-ok-600" data-wa-connected="1"><Check className="h-4 w-4" strokeWidth={2.6} />Reading</span>)}
        {admin && (
          <Menu align="end" width={250} trigger={<button type="button" aria-label="More for WhatsApp" className={cn(ROUND_BTN, 'text-ink-2 hover:bg-wash-2')} data-wa-more><MoreHorizontal /></button>}>
            {last && <MenuItem icon={<FlaskConical className="h-4 w-4" />} onSelect={() => setMore('try')} data-wa-see-try>Try a message</MenuItem>}
            <MenuItem icon={<Link2 className="h-4 w-4" />} onSelect={() => setMore('steps')} data-wa-see-steps>{last ? 'How it’s connected' : 'Connect the number'}</MenuItem>
          </Menu>
        )}
      </div>
      <p className="m-0 border-t border-line-2 px-6 py-4 text-[0.9375rem] leading-relaxed text-ink-2 max-sm:px-4" data-wa-hand-words>
        {last ? <>Tile OS reads what comes in and makes the to-dos. The last one came {last.when}. What you send goes from your own WhatsApp, with one press.</> : 'Tile OS writes the message and opens his chat. You press send there, from your own phone or computer. When he accepts or approves on our page, it shows here by itself.'}
      </p>
      {last && admin && <AnswerHere on={false} onClick={soft} />}
      {last && admin && <WhoRings />}
    </Card>
    {more === 'steps' && <Modal level={0} size="md" onClose={() => setMore('')} title="How WhatsApp is connected" sub="Meta can close a number that has software on it. First prove the company to them, in Meta’s Security Center." bodyClass="px-6 pb-6 pt-2 max-sm:px-4"><Steps st={st} has={!!st && st.ok && st.key} con={con} connect={connect} /></Modal>}
    {more === 'try' && <TryIt onClose={() => setMore('')} />}
    </div>
  )
}
/** (Jan 1, 12:33, Jacob: "We gotta figure out the messages, incoming, outgoing, Meta") answering from inside Tile OS, on or off, right on the card: it
 *  was under ··· */
function AnswerHere({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <label className={cn(LINE, 'cursor-pointer py-3')} data-wa-soft={on ? '1' : '0'}>
      <span className={NAME}>Answer from Tile OS<span className="mt-0.5 block text-[0.875rem] leading-snug text-muted">Whoever wrote in the last day. Anyone else gets it from your own WhatsApp, with one press.</span></span>
      <Switch on={on} onClick={onClick} label="Answer from Tile OS" />
    </label>
  )
}
/** whose phone rings for what comes in: the job, the bills, the prices */
function WhoRings() {
  const s = useStore(), team = s.team as { key: string; role?: string; status?: string }[]
  const people = s.team.filter((m) => m.status !== 'off' && m.role !== 'crew' && m.role !== 'client' && PEOPLE[m.key as PersonKey]).map((m) => m.key as PersonKey)
  const give = (k: keyof WaWho, p?: PersonKey) => s.commit((x) => { const w = { ...(x.rules.waWho || {}) }; if (p) w[k] = p; else delete w[k]; x.rules.waWho = w }, undefined, { undo: false })
  return (
    <section data-wa-who>
      <h3 className="m-0 border-t border-line-2 bg-wash px-6 py-2 text-[0.8125rem] font-semibold text-ink-2 max-sm:px-4">Whose phone rings</h3>
      {TOPICS.map((t, i) => {
        const picked = s.rules.waWho?.[t.key] as PersonKey | undefined, usual = whoGets(t.key, { team })?.to as PersonKey | undefined, who = (whoGets(t.key, { team, rules: s.rules.waWho })?.to || usual) as PersonKey | undefined
        return (
          <div key={t.key} className={cn(LINE, !i && 'border-t-0')} title={t.about} data-wa-who-row={t.key}>
            <span className={NAME}>{t.label}</span>
            <Menu align="end" width={260} trigger={
              <button type="button" className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full pl-1 pr-2 text-[0.9375rem] font-medium text-ink transition hover:bg-wash-2" aria-label={`Who gets ${t.label.toLowerCase()}`} data-wa-who-pick={who || ''}>
                {who ? <><Avatar who={who} size={26} />{PEOPLE[who]?.short}</> : <span className="pl-2 text-muted">Nobody yet</span>}<ChevronDown className="h-4 w-4 text-faint" />
              </button>
            }>
              {people.map((p) => <MenuItem key={p} icon={<Avatar who={p} size={22} />} checked={who === p} hint={PEOPLE[p]?.roleLabel} onSelect={() => give(t.key, p === usual && t.key !== 'job' ? undefined : p)} data-wa-who-person={p}>{PEOPLE[p]?.name}</MenuItem>)}
              {t.key === 'job' && picked && <><MenuSep /><MenuItem onSelect={() => give('job')} data-wa-who-usual>Each job’s own site manager</MenuItem></>}
            </Menu>
          </div>
        )
      })}
    </section>
  )
}
function Connected() {
  const s = useStore(), forms = useWaForms()
  const [st, setSt] = React.useState<Awaited<ReturnType<NonNullable<typeof REAL.waSetup>>> | null>(null)
  const [con, setCon] = React.useState<Con | 'busy' | null>(null), [more, setMore] = React.useState<'' | 'steps' | 'words' | 'try'>('')
  React.useEffect(() => { if (REAL.waSetup) void REAL.waSetup().then(setSt).catch((e) => setSt({ ok: false, why: e?.message || 'Couldn’t check' })); void loadForms() }, [])
  const connect = () => { if (!REAL.waConnect || con === 'busy') return; setCon('busy'); void REAL.waConnect().then(setCon).catch((e) => setCon({ ok: false, why: e?.message || 'Couldn’t reach Tile OS’s server' })) }
  const stop = () => s.commit((x) => { delete x.rules.waSoft }, 'WhatsApp goes by hand', { sub: 'Tile OS writes it and opens his chat. You press send.', undo: false })
  const admin = !!REAL.admin, key = !!st && st.ok && st.key, now = con && con !== 'busy' ? con : null
  /* it works: a message has come through it, or Connect just said so */
  const phone = (now?.ok && now.numbers.find((n) => n.linked)?.phone) || officePhone(s), on = !!phone && (st === null || key)
  /* (17:05: it was locked for a review, and this still said "Connected") what WhatsApp says right now */
  const stand = st?.ok ? st.number : undefined
  const list = forms.forms || [], first = !formsOff(s.rules)
  const people = s.team.filter((m) => m.status !== 'off' && m.role !== 'crew' && m.role !== 'client' && PEOPLE[m.key as PersonKey]).map((m) => m.key as PersonKey)
  /* (someone who's on, and lost his number since: still there, to turn off. Whoever has the office's own number has it all on his phone) */
  const num = (p: PersonKey) => ten(phoneOf(s, { kind: 'person', key: p })), reach = people.filter((p) => !!s.rules.waTeam?.[p] || (!!num(p) && num(p) !== ten(phone)))
  return (
    <div data-wa-card={on ? 'on' : 'off'}><Card pad={false}>
      <div className="flex items-center gap-3 px-6 py-4 max-sm:px-4">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-wash-2 text-ink-2"><MessageCircle className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1"><span className="block text-[0.9375rem] font-semibold text-ink">WhatsApp</span><span className="block text-[0.8125rem] text-muted max-sm:whitespace-nowrap">{phone ? phoneShown(phone) : 'The office’s number, in Tile OS'}</span></span>
        {on && (stand && !stand.ok ? <span className="shrink-0 text-right text-[0.84375rem] font-semibold leading-snug text-warn-700 max-sm:max-w-[7.5rem]" data-wa-connected="0">{stand.word}</span> : <span className="inline-flex shrink-0 items-center gap-1.5 text-[0.84375rem] font-semibold text-ok-600" data-wa-connected="1"><Check className="h-4 w-4" strokeWidth={2.6} />Connected</span>)}
        {REAL.cloud && admin && on && (
          <Menu align="end" width={250} trigger={<button type="button" aria-label="More for WhatsApp" className={cn(ROUND_BTN, 'text-ink-2 hover:bg-wash-2')} data-wa-more><MoreHorizontal /></button>}>
            {first && <MenuItem icon={<ListChecks className="h-4 w-4" />} onSelect={() => setMore('words')} data-wa-see-words>What Meta approves</MenuItem>}
            <MenuItem icon={<FlaskConical className="h-4 w-4" />} onSelect={() => setMore('try')} data-wa-see-try>Try a message</MenuItem>
            <MenuItem icon={<Link2 className="h-4 w-4" />} onSelect={() => setMore('steps')} data-wa-see-steps>How it’s connected</MenuItem>
          </Menu>
        )}
        {REAL.cloud && admin && !on && <Button size="sm" onClick={stop} data-wa-stop>Send by hand</Button>}
      </div>
      {!REAL.cloud ? <p className="m-0 border-t border-line-2 px-6 py-4 text-[0.9375rem] text-muted max-sm:px-4">In the real app (signed in), this is where WhatsApp is connected.</p>
        : !on ? <div className="border-t border-line-2 px-6 py-5 max-sm:px-4"><Steps st={st} has={key} con={con} connect={connect} /></div>
        : (
          <>
            {admin && <AnswerHere on onClick={stop} />}
            {admin && <WhoRings />}
            {/* (Dec 30, 8:11: "people are used to communicate from WhatsApp, including Yakov and David") they stay there: lib/wateam */}
            {admin && (
              <section data-wa-team>
                <h3 className="m-0 border-t border-line-2 bg-wash px-6 py-2 text-[0.8125rem] font-semibold text-ink-2 max-sm:px-4">Who gets job messages on his own WhatsApp</h3>
                <p className="m-0 px-6 pb-1 pt-3 text-[0.875rem] leading-snug text-muted max-sm:px-4">What’s written on his jobs comes to his WhatsApp. He swipes it to answer, and it’s on that job for everyone.</p>
                {reach.map((p, i) => {
                  const is = !!s.rules.waTeam?.[p]
                  return (
                    <label key={p} className={cn(LINE, 'min-h-[3.25rem] cursor-pointer', !i && 'border-t-0')} data-wa-team-row={p}>
                      <Avatar who={p} size={28} />
                      <span className={NAME}>{PEOPLE[p]?.short}</span>
                      <Switch on={is} onClick={() => s.commit((x) => { const l = { ...(x.rules.waTeam || {}) }; if (is) delete l[p]; else l[p] = true; x.rules.waTeam = l }, is ? `${PEOPLE[p]?.short} is off` : `${PEOPLE[p]?.short} is on`, { sub: is ? 'His phone tells him from Tile OS again.' : 'What’s written on his jobs comes to his WhatsApp.', undo: false })} label={`Job messages on ${PEOPLE[p]?.short}’s WhatsApp`} />
                    </label>
                  )
                })}
                {people.some((p) => !num(p) && !s.rules.waTeam?.[p]) && <p className={cn('m-0 px-6 py-3 text-[0.875rem] leading-snug text-muted max-sm:px-4', reach.length > 0 && 'border-t border-line-2')} data-wa-team-missing>Someone isn’t here? He has no phone number yet. Add it under Team.</p>}
              </section>
            )}
            {/* (17:09: "nothing goes out from that number unless one of you presses Send") all of it is off till it's turned on here */}
            {admin && (
              <section data-wa-auto>
                <h3 className="m-0 border-t border-line-2 bg-wash px-6 py-2 text-[0.8125rem] font-semibold text-ink-2 max-sm:px-4">What goes out by itself</h3>
                {/* (Dec 31) the ones that would write first need Meta's approval: off (lib/wahand), so they aren't here */}
                {BY_ITSELF.filter((a) => first || !a.form).map((a, i) => {
                  const is = !!s.rules.wa?.[a.key], ok = !a.form || list.find((f) => f.key === a.form)?.status === 'approved'
                  return (
                    <label key={a.key} className={cn(LINE, 'cursor-pointer', !i && 'border-t-0')} title={ok ? undefined : 'Once Meta approves it'} data-wa-auto-row={a.key}>
                      <span className={cn(NAME, !ok && !is && 'text-muted')}>{a.label}</span>
                      <Switch on={is} disabled={!ok && !is} onClick={() => setWaAuto(a.key, !is)} label={a.label} />
                    </label>
                  )
                })}
              </section>
            )}
          </>
        )}
    </Card>
    {more === 'steps' && <Modal level={0} size="md" onClose={() => setMore('')} title="How WhatsApp is connected" bodyClass="px-6 pb-6 pt-2 max-sm:px-4"><Steps st={st} has={key} con={con} connect={connect} /></Modal>}
    {more === 'words' && <Modal level={0} size="md" onClose={() => setMore('')} title="What Meta approves" sub="WhatsApp only lets us write to someone first with these." bodyClass="px-6 pb-6 pt-1 max-sm:px-4"><Words /></Modal>}
    {more === 'try' && <TryIt onClose={() => setMore('')} />}
    </div>
  )
}

/** the messages Meta looks at, and how each one stands */
function Words() {
  const list = useWaForms((x) => x.forms)
  return (
    <div className="flex flex-col" data-wa-forms>
      {WA_FORMS.map((f) => {
        const at = list?.find((x) => x.key === f.key), status = at?.status || (list ? 'none' : undefined)
        return (
          <div key={f.key} className="border-t border-line-2 py-3.5 first:border-t-0" data-wa-form={f.key} data-wa-form-status={status || ''}>
            <div className="flex items-baseline gap-4"><span className="min-w-0 flex-1 text-[0.9375rem] font-semibold text-ink">{f.label}</span>{status && <span className={cn('shrink-0 text-[0.8125rem] font-medium', status === 'approved' ? 'text-ok-600' : status === 'rejected' || status === 'paused' ? 'text-bad-600' : 'text-muted')} data-wa-form-state>{STATUS[status]}</span>}</div>
            <p className="m-0 mt-1 text-[0.875rem] leading-snug text-ink-2" data-wa-form-words>{formWords(f, f.example)}</p>
            {status === 'rejected' && at?.why && <p className="m-0 mt-1 text-[0.8125rem] text-bad-600">{at.why}</p>}
          </div>
        )
      })}
    </div>
  )
}

/** (Dec 23) the way Telnyx's screens are: the account at Paid (a trial can't use WhatsApp), the number through Meta's steps, the key.
 *  Then Connect does the rest */
function Steps({ st, has, con, connect }: { st: { ok: true; url: string } | { ok: false; why: string } | null; has: boolean; con: Con | 'busy' | null; connect: () => void }) {
  const copy = async (url: string) => { try { await navigator.clipboard.writeText(url) } catch { /* no clipboard */ } toast('Copied. Paste it in Telnyx') }
  return (
    <ol className="m-0 flex list-decimal flex-col gap-3 pl-5 text-[0.9375rem] leading-relaxed text-ink-2" data-wa-steps>
      <li>Telnyx account at <b>Paid</b> level (a trial account can’t use WhatsApp): portal.telnyx.com/#/account/account-levels.</li>
      <li>In Telnyx, open <b>Messaging</b>, then <b>WhatsApp</b>, and click <b>Connect WhatsApp Business</b>. Follow Meta’s steps with the office number. If it has the WhatsApp Business app, pick the option to keep using the app.</li>
      <li>In Telnyx, click your name at the top right, then <b>API Keys</b>, then <b>Create API Key</b>. In Lovable, ask: <b>“Add a secret named TELNYX_API_KEY”</b> and paste it.
        <span className={has ? 'ml-2 inline-flex items-center gap-1 font-semibold text-ok-700' : 'ml-2 text-muted'} data-wa-key={has ? '1' : '0'}>{has ? <><Check className="h-4 w-4" />In</> : 'Not in yet'}</span></li>
      <li>Press <b>Connect</b>. Tile OS sets up Telnyx by itself.
        <div className="mt-2 flex flex-col gap-2">
          <Button variant="primary" icon={<Link2 />} onClick={connect} disabled={con === 'busy'} className="self-start" data-wa-connect>{con === 'busy' ? 'Connecting' : con?.ok ? 'Connect again' : 'Connect'}</Button>
          {con && con !== 'busy' && (con.ok ? con.numbers.map((n) => (
            <span key={n.phone} className={n.linked ? 'inline-flex items-center gap-1.5 font-semibold text-ok-700' : 'text-bad-700'} data-wa-number>{n.linked ? <><Check className="h-4 w-4" />{phoneShown(n.phone)} is connected{/pending|onboarding|sync/.test(n.state) ? '. WhatsApp is still finishing its side: try a message in a few minutes' : ''}</> : `${phoneShown(n.phone)} didn’t connect. Press Connect again.`}</span>
          )) : (
            <div className="flex flex-col gap-2" data-wa-connect-error>
              <div className="text-bad-700">{con.why}</div>
              {/* the way by hand, only if Connect can't: the address for the profile's Webhook URL */}
              {st && st.ok && <div className="flex min-w-0 items-center gap-2"><input readOnly value={st.url} aria-label="The webhook address" onFocus={(e) => e.target.select()} className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-pure px-3 text-[0.8125rem] text-ink-2 outline-none" data-wa-url /><Button size="sm" icon={<Copy />} onClick={() => copy(st.url)}>Copy</Button></div>}
            </div>
          ))}
        </div>
      </li>
      <li>Text the number from your phone. It shows in the Inbox in a few seconds.</li>
    </ol>
  )
}

/** (Dec 23) a message typed here goes the same way one from WhatsApp does: in the Inbox from that person, with the to-dos it asks for */
function TryIt({ onClose }: { onClose: () => void }) {
  const s = useStore(), people = [...insidePeople(s), ...CREWS.filter((k) => PEOPLE[k])]
  const [who, setWho] = React.useState<PersonKey>(people.includes('yakov' as PersonKey) ? ('yakov' as PersonKey) : people[0]), [text, setText] = React.useState('')
  const send = () => {
    const v = text.trim(), phone = s.team.find((m) => m.key === who)?.phone || crewInfo[who]?.phone || ''
    if (!v) return
    s.commit((st) => { st.notices.unshift({ id: 'wa.try' + Date.now().toString(36), text: 'A WhatsApp message', when: 'Just now', kind: 'field', unread: true, wa: { from: phone, name: PEOPLE[who]?.name || who, body: v } }) }, 'Sent the way WhatsApp sends it', { sub: 'In a few seconds it’s in the Inbox, with the to-dos it asks for.', undo: false })
    onClose()
  }
  return (
    <Modal level={0} size="sm" fit onClose={onClose} title="Try a message" sub="As if it came on WhatsApp. Nothing goes out." bodyClass="px-6 pb-6 pt-2 max-sm:px-4" footer={<Button variant="primary" icon={<Send />} disabled={!text.trim()} onClick={send} className="ml-auto" data-wa-try-send>Send it</Button>}>
      <div className="flex flex-col gap-3" data-wa-try>
        <SearchSelect value={who} onChange={(v) => setWho(v as PersonKey)} search width={320} label="From" options={people.map((k) => ({ key: k, label: PEOPLE[k]?.name || k }))} />
        <TextArea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="Like: Need 4 bags of grout at 4 Cedar tomorrow" data-wa-try-text />
      </div>
    </Modal>
  )
}
