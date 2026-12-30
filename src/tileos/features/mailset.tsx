/* Settings, Email: the emails that come in (Dec 30, Jacob: "are we going to connect all emails?… I use Gmail. I believe estimating uses
 * Outlook"). A line for each mailbox that's connected in Lovable: whose it is, how many came in, and one switch. Off till it's turned on:
 * nothing is read before that. Nothing connected yet: the steps, the way Lovable's screens are, and nothing else. The admin's only */
import * as React from 'react'
import { ChevronDown, Inbox, RefreshCw } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { Avatar, Button, ROUND_BTN } from '@/tileos/components/ui/core'
import { Card } from '@/tileos/components/ui/page'
import { Menu, MenuItem, Modal } from '@/tileos/components/ui/overlay'
import { cn } from '@/tileos/lib/utils'
import { REAL } from '@/tileos/lib/save'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import type { BoxNow } from '@/lib/mailin'
import { low, whoMail } from '@/lib/mailjob'
import { insidePeople } from './steps-ui'
import { Switch } from './automations'
import { mailData } from './mails'

const LINE = 'flex min-h-[4.25rem] items-center gap-4 border-t border-line-2 px-5 py-2.5 max-sm:flex-wrap max-sm:gap-x-3 max-sm:gap-y-1.5 max-sm:px-4'
type Now = Awaited<ReturnType<NonNullable<typeof REAL.mailBoxes>>>
export function MailInCard() {
  const s = useStore(), [st, setSt] = React.useState<Now | null>(null), [busy, setBusy] = React.useState(false), [steps, setSteps] = React.useState(false), live = React.useRef(true)
  const ask = React.useCallback(async (read?: boolean) => { if (!REAL.mailBoxes) return; setBusy(true); const r = await REAL.mailBoxes(read).catch(() => ({ ok: false as const, why: 'Couldn’t reach the server' })); if (live.current) { setSt(r); setBusy(false) } }, [])
  React.useEffect(() => { live.current = true; void ask(); return () => { live.current = false } }, [ask])
  if (!REAL.mailBoxes || !REAL.admin) return null
  const boxes = st?.ok ? st.boxes : [], on = s.rules.mailIn?.on || {}, any = boxes.some((b) => !!on[low(b.email)])
  const rule = (f: (m: NonNullable<typeof s.rules.mailIn>) => void, msg?: string, sub?: string) => s.commit((x) => { const m = (x.rules.mailIn ||= {}); f(m) }, msg, { sub, undo: false })
  const flip = (b: BoxNow) => {
    const e = low(b.email), is = !!on[e]
    rule((m) => { const l = (m.on ||= {}); if (is) delete l[e]; else l[e] = new Date().toISOString() }, is ? `${b.email} is off` : `${b.email} is on`, is ? 'What already came in stays.' : 'The last two weeks about your jobs come in now.')
    /* (once it's saved: what's there comes in right away, not within the minute) */
    if (!is) setTimeout(() => void ask(true), 3500)
  }
  return (
    <div data-mail-in={!st ? '' : !st.ok ? 'err' : boxes.length ? (any ? 'on' : 'off') : 'none'}><Card pad={false}>
      <div className="flex items-center gap-3 px-5 py-4 max-sm:px-4">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-wash-2 text-ink-2"><Inbox className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1"><span className="block text-[0.9375rem] font-semibold text-ink">Emails that come in</span><span className="block text-[0.8125rem] leading-snug text-muted">Only the ones about a job, on that job. The rest stays in your mailbox.</span></span>
        {boxes.length > 0 && <button type="button" onClick={() => void ask(any)} disabled={busy} aria-label="Check now" title="Check now" className={cn(ROUND_BTN, 'shrink-0 text-ink-2 hover:bg-wash-2 disabled:opacity-50')} data-mail-in-check><RefreshCw className={cn(busy && 'animate-spin')} /></button>}
      </div>
      {!st ? <p className="m-0 border-t border-line-2 px-5 py-4 text-[0.9375rem] text-muted max-sm:px-4">Checking</p>
        : !st.ok ? <p className="m-0 border-t border-line-2 px-5 py-4 text-[0.9375rem] text-bad-600 max-sm:px-4" data-mail-in-why>{st.why}</p>
        : !boxes.length ? <div className="border-t border-line-2 px-5 py-5 max-sm:px-4"><Steps /></div>
        : (
          <>
            {boxes.map((b) => <Box key={b.key} b={b} since={on[low(b.email)]} onFlip={() => flip(b)} onWhose={(k) => rule((m) => { (m.whose ||= {})[low(b.email)] = k }, `${b.email} is ${PEOPLE[k]?.short}’s`)} />)}
            <div className="flex justify-end border-t border-line-2 px-5 py-3 max-sm:px-4"><Button onClick={() => setSteps(true)} data-mail-in-more>Connect another mailbox</Button></div>
          </>
        )}
    </Card>
    {steps && <Modal level={0} size="md" onClose={() => setSteps(false)} title="Connect a mailbox" bodyClass="px-6 pb-6 pt-2 max-sm:px-4"><Steps /></Modal>}
    </div>
  )
}

/** a mailbox: whose it is, whether it works, how many came in, and its switch */
function Box({ b, since, onFlip, onWhose }: { b: BoxNow; since?: string; onFlip: () => void; onWhose: (k: PersonKey) => void }) {
  const s = useStore(), e = low(b.email), who = (s.rules.mailIn?.whose?.[e] || whoMail(mailData(s), e).key) as PersonKey | undefined, bad = !!b.why || !b.ok
  const said = bad ? `${b.word}. ${b.why || 'It doesn’t answer'}` : !since ? `${b.word}. Off` : [b.word, b.kept ? `${b.kept} came in` : 'Nothing about a job yet', b.behind && 'still going through the last two weeks'].filter(Boolean).join(' · ')
  return (
    <div className={LINE} data-mail-in-box={b.email} data-on={since ? '1' : '0'}>
      <span className="min-w-0 flex-1 max-sm:basis-[calc(100%-4rem)]"><span className="block break-all text-[0.9375rem] font-medium leading-snug text-ink">{b.email || b.word}</span><span className={cn('block text-[0.8125rem] leading-snug', bad ? 'text-bad-600' : 'text-muted')} data-mail-in-state>{said}</span></span>
      <Menu align="end" width={260} trigger={
        <button type="button" className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full pl-1 pr-2 text-[0.9375rem] font-medium text-ink transition hover:bg-wash-2 max-sm:order-last max-sm:-ml-1" aria-label={`Whose mailbox ${b.email} is`} data-mail-in-whose={who || ''}>
          {who && PEOPLE[who] ? <><Avatar who={who} size={26} />{PEOPLE[who]?.short}</> : <span className="pl-2 font-semibold text-brand-700 max-sm:pl-0">Whose is it?</span>}<ChevronDown className="h-4 w-4 text-faint" />
        </button>
      }>
        {insidePeople(s).map((p) => <MenuItem key={p} icon={<Avatar who={p} size={22} />} checked={who === p} hint={PEOPLE[p]?.roleLabel} onSelect={() => onWhose(p)} data-mail-in-person={p}>{PEOPLE[p]?.name}</MenuItem>)}
      </Menu>
      <Switch on={!!since} disabled={!b.email || (!b.ok && !since)} onClick={onFlip} label={`Bring in the emails of ${b.email || b.word}`} />
    </div>
  )
}

/** the way it goes in Lovable, one at a time */
function Steps() {
  return (
    <ol className="m-0 flex list-decimal flex-col gap-3 pl-5 text-[0.9375rem] leading-relaxed text-ink-2" data-mail-in-steps>
      <li>In Lovable, open <b>Connectors</b> and pick <b>Gmail</b>, or <b>Microsoft Outlook</b>.</li>
      <li>Press <b>More options</b>, then <b>App + chat connector</b>.</li>
      <li>In <b>Display name</b> write whose it is, like “Office Gmail”. If it lists permissions, reading email has to be on. Press <b>Connect</b>.</li>
      <li>Sign in to that mailbox and press <b>Allow</b>.</li>
      <li>In the project’s chat in Lovable, write: <b>“Link the connection Office Gmail to this project. Don’t change any code.”</b> Pick it on the card that comes up.</li>
      <li>Press <b>Publish</b>, then <b>Publish changes</b>. Then come back here: the mailbox is in this list, and you turn it on.</li>
    </ol>
  )
}
