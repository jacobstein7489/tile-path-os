/* (Dec 29, 11:14, Jacob: "I don't want to send updates every time I finish a job. I want to send at the end of the day all the jobs I
 * visited"; 11:17: "I want to send the raw video… so David can watch the video") The end of the day, one window. On the green: who
 * gets it and which jobs, every one saved today checked already. Beside it what he gets, for real: the day's page with the whole
 * videos, the WhatsApp, the email. One Send. A contractor can get his own job with it: only what got done, never what's said for
 * the office */
import * as React from 'react'
import { Send } from 'lucide-react'
import { cn } from '@/tileos/lib/utils'
import { useStore, meOf, type Store } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { showPop } from '@/tileos/lib/pop'
import { Button } from '@/tileos/components/ui/core'
import { SearchSelect } from '@/tileos/components/ui/select'
import { FitLine } from '@/tileos/components/ui/fit'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import type { Media } from '@/tileos/data/field'
import { TODAY, dayLongFull, dayShort } from '@/tileos/lib/today'
import { dayView } from '@/tileos/lib/dayview'
import { fileUrl, useSending } from '@/tileos/lib/files'
import { dayRows, daySentWords, dayTo, sentDay, type DayRow } from './dayjobs'
import { pagesReady } from './pocheck'
import { dayMailWords } from './daymailout'
import { mailOut } from './mailout'
import type { Goes } from './pomail'
import { Gets, Mark, Tabs, usePage, WayRow, type Seen, type Way } from './sendpo'
import { PoShell } from './poview'
import { isEmail, isPhone } from './reach'
import { andList, shareUpdate, updatePeople } from './updateout'
import { sendPage } from './wachat'
import { askOwn, SendButton, useHand, useReady, wasOpened, type OwnMsg } from './ownwa'

const S = () => useStore.getState()
const setTo = (o: Partial<NonNullable<Store['rules']['dayTo']>>) => S().commit((s) => { s.rules.dayTo = { ...(s.rules.dayTo || {}), ...o } }, undefined, { undo: false })

/** what goes out with it, word for word */
export function dayGoes(s: Store, day: string, rows: DayRow[], first: string, link: string, inApp?: boolean): Goes & { project: string; pics: ReturnType<typeof dayMailWords>['pics']; plain: string } {
  const n = rows.length, names = rows.map((r) => r.job.name), when = day === TODAY ? 'today’s' : `${dayShort(day)}’s`, films = rows.some((r) => r.videos)
  const list = names.length > 5 ? `${names.slice(0, 4).join(', ')} and ${names.length - 4} more` : andList(names)
  const m = dayMailWords(s, { day, jobs: rows.map((r) => r.job.id), link, first, inApp })
  return {
    form: 'update', project: n === 1 ? names[0] : `${when} ${n} jobs`, pics: m.pics, plain: m.text,
    text: `Hi ${first}, here ${n === 1 ? `is ${when} job` : `are ${when} ${n} jobs`}: ${list}. Open it to see what got done${films ? ' and watch the videos' : ''}: ${link}`,
    mail: { subject: m.subject, html: m.html },
  }
}
/** out it goes: to him, then each contractor his own job. What didn't go says why; own: what goes from his own WhatsApp */
async function send(day: string, rows: DayRow[], on: Record<Way, boolean>, theirs: string[]): Promise<{ why?: string; own: OwnMsg[] }> {
  const s = S(), to = dayTo(s), ids = rows.map((r) => r.job.id), from = PEOPLE[meOf(s.role)]?.short || 'the office', by: string[] = [], bad: string[] = [], own: OwnMsg[] = [], here = wasOpened({ t: 'day', day, ids })
  if (REAL.cloud) {
    if (!(await pagesReady())) return { why: 'Publish Tile OS first, then send it', own }
    const link = REAL.dayLink ? await REAL.dayLink(day, ids, from) : null
    if (!link) return { why: 'The page couldn’t be made just now. Try again in a minute', own }
    const goes = dayGoes(s, day, rows, to.name, link)
    if (on.wa && to.phone) { const r: { ok: boolean; own?: boolean; why?: string } = here ? { ok: true } : await sendPage({ phone: to.phone, name: to.name, project: goes.project, text: goes.text, form: 'update', link }); if (r.ok) by.push('WhatsApp'); else if (r.own) own.push({ name: to.name, phone: to.phone, text: goes.text, mark: { t: 'day', day, ids } }); else bad.push(`WhatsApp: ${r.why}`) }
    if (on.mail && to.email) { const r = await mailOut({ to: [to.email], subject: goes.mail.subject, html: goes.mail.html, text: goes.plain, attachments: goes.pics }, s); if (r.ok) by.push('email'); else bad.push(`Email: ${r.why}`) }
    if (!by.length && !own.length) return { why: bad.join('. ') || 'It didn’t go', own }
  } else by.push(...(on.wa ? ['WhatsApp'] : []), ...(on.mail ? ['email'] : []))
  /* (only from his own WhatsApp: he has it once that's opened) */
  if (by.length) S().commit((st) => sentDay(st, day, ids, to.name, by), `${ids.length === 1 ? rows[0].job.name : `${ids.length} jobs`} sent to ${to.name}`, { undo: false, sub: [`By ${andList(by)}.`, bad.length ? `${bad.join('. ')}.` : ''].filter(Boolean).join(' ') })
  if (theirs.length) void (async () => {
    const miss: string[] = []
    for (const id of theirs) { const r = rows.find((x) => x.job.id === id), who = updatePeople(S(), id).filter((p) => p.on); if (!r || !who.length) continue; const x = await shareUpdate(id, r.entries[0].id, who); miss.push(...x.bad.map((y) => `${y.name}: ${y.why}`)) }
    if (miss.length) showPop({ title: miss.length === 1 ? 'One contractor didn’t get it' : `${miss.length} contractors didn’t get it`, sub: `${miss.join('. ')}.`, tone: 'warn' })
  })()
  return { own }
}

/** the whole videos (each kept file's own link), for the page shown here */
function useSrc(media: Media[]): (m: Media) => { url: string; thumb?: string } | undefined {
  const files = useStore((s) => s.files), [urls, setUrls] = React.useState<Record<string, string>>({})
  const ids = media.map((m) => m.fileId).filter((x): x is string => !!x)
  React.useEffect(() => {
    let on = true
    ids.filter((id) => !urls[id]).forEach((id) => { const f = files.find((x) => x.id === id); if (f) void fileUrl(f).then((u) => { if (on && u) setUrls((x) => ({ ...x, [id]: u })) }).catch(() => undefined) })
    return () => { on = false }
  }, [ids.join()]) // eslint-disable-line react-hooks/exhaustive-deps
  return (m) => { const f = m.fileId ? files.find((x) => x.id === m.fileId) : undefined; return { url: (m.fileId && urls[m.fileId]) || (f ? (m.kind === 'video' ? '' : f.thumb || '') : m.url || ''), thumb: f?.thumb } }
}

export function SendDayModal({ day = TODAY, level }: { day?: string; level: number }) {
  const s = useStore()
  const all = dayRows(s, day), to = dayTo(s), rules = s.rules.dayTo || {}
  const [off, setOff] = React.useState<string[]>(() => (all.some((r) => !r.sent) ? all.filter((r) => r.sent).map((r) => r.job.id) : []))
  const rows = all.filter((r) => !off.includes(r.job.id))
  const on: Record<Way, boolean> = { wa: !rules.noWa || !!rules.noMail, mail: !rules.noMail || !!rules.noWa }
  const at: Record<Way, string> = { wa: to.phone || '', mail: to.email || '' }
  const [typed, setTyped] = React.useState<Partial<Record<Way, string>>>({})
  const say: Record<Way, string> = { wa: typed.wa ?? at.wa, mail: typed.mail ?? at.mail }
  const good: Record<Way, boolean> = { wa: isPhone(say.wa), mail: isEmail(say.mail) }
  const ways = (['wa', 'mail'] as Way[]).filter((w) => on[w]), known = ways.every((w) => at[w])
  const [open, setOpen] = React.useState(!known)
  const [busy, setBusy] = React.useState(false), [why, setWhy] = React.useState('')
  const turn = (w: Way) => { const next = { ...on, [w]: !on[w] }; if (!next.wa && !next.mail) next[w === 'wa' ? 'mail' : 'wa'] = true; setTo({ noWa: !next.wa || undefined, noMail: !next.mail || undefined }) }
  const people = s.team.filter((m) => m.role !== 'crew' && m.status !== 'off').map((m) => ({ key: m.key as string, label: `${m.first} ${m.last || ''}`.trim() }))
  const curKey = to.key || people.find((p) => p.label.toLowerCase() === to.name.toLowerCase())?.key || 'typed'
  /* the contractors: each his own job, the people on it picked last time */
  const theirs = rows.map((r) => ({ r, who: updatePeople(s, r.job.id).filter((p) => p.on) })).filter((x) => x.who.length)
  const [skip, setSkip] = React.useState<string[]>([])
  const share = !!rules.theirs, gets = share ? theirs.filter((x) => !skip.includes(x.r.job.id)) : []
  /* what he gets */
  const media = rows.flatMap((r) => r.entries.flatMap((e) => e.rooms.flatMap((x) => x.media || []))), src = useSrc(media)
  const view = dayView({ day: dayLongFull(day), from: PEOPLE[meOf(s.role)]?.short || 'the office', jobs: rows.map((r) => ({ id: r.job.id, name: r.job.name, address: r.job.address, pct: r.job.pct, entries: r.entries, rooms: s.rooms[r.job.id] || [] })), src })
  const html = usePage(JSON.stringify(view), (m) => m.renderDay(view))
  const goes = dayGoes(s, day, rows, to.name, `https://cobblestone.lovable.app/v/d.${day}.preview`, true)
  const [seen, setSeen] = React.useState<Seen>('page')
  /* a video that isn't up yet: from the update itself (it can be on another phone), and how far, when it's going up from here */
  const late = REAL.files ? media.filter((m) => m.kind === 'video' && !m.fileId).length : 0, up = useSending((x) => { const l = x.list.filter((f) => f.video && f.pct != null); return l.length ? Math.round(l.reduce((n, f) => n + (f.pct || 0), 0) / l.length) : null })
  const ready = rows.length > 0 && ways.some((w) => good[w]) && ways.every((w) => good[w] || !say[w].trim()) && !busy
  const go = async () => {
    const keep = Object.fromEntries(ways.filter((w) => good[w] && say[w].trim() !== at[w]).map((w) => [w === 'wa' ? 'phone' : 'email', say[w].trim()]))
    if (Object.keys(keep).length) setTo(keep)
    setBusy(true); setWhy('')
    const r = await send(day, rows, on, gets.map((x) => x.r.job.id)).catch(() => ({ why: 'It didn’t go. Try again in a minute', own: [] as OwnMsg[] }))
    setBusy(false)
    if (r.why) setWhy(r.why); else { S().close(); askOwn(r.own) }
  }
  /* (Dec 30, 20:53) his WhatsApp opens with the press itself, written: the day's address is asked for while it's looked at. (The day is
     saved for it when it's sent) */
  const hand = useHand(), num = hand && REAL.cloud && ready && on.wa && good.wa ? say.wa.trim() : '', ids = rows.map((r) => r.job.id)
  const msg = useReady(num ? JSON.stringify([day, to.name, num, ids]) : '', async () => {
    if (!REAL.dayLink || (REAL.pagesLive && !(await REAL.pagesLive()))) return null
    const link = await REAL.dayLink(day, ids, PEOPLE[meOf(S().role)]?.short || 'the office', true)
    return link ? { name: to.name, phone: num, text: dayGoes(S(), day, rows, to.name, link).text, mark: { t: 'day', day, ids } } : null
  })
  const was = daySentWords(s, day), more = all.filter((r) => !r.sent).length
  const flip = (id: string) => setOff(off.includes(id) ? off.filter((x) => x !== id) : [...off, id])
  const side = (
    <div className="flex flex-col gap-5" data-send-day={rows.length}>
      <div className="on-paper rounded-[0.875rem] bg-[#f7f4ed] px-3.5 shadow-[0_0.375rem_1.25rem_-0.5rem_rgba(0,0,0,.35)]" data-day-to={to.name}>
        <div className="flex min-h-14 items-center gap-3">
          <span className="min-w-0 flex-1"><span className="block text-[1rem] font-semibold leading-snug text-ink">To {to.name}</span>{!open && <span className="block text-[0.875rem] leading-snug text-muted">{ways.length > 1 ? 'WhatsApp and email' : ways[0] === 'wa' ? 'WhatsApp' : 'Email'}</span>}</span>
          {known && <button type="button" onClick={() => { setOpen(!open); setTyped({}) }} aria-expanded={open} className="min-h-10 shrink-0 text-[0.9375rem] font-semibold text-brand-700 hover:underline" data-day-ways>{open ? 'Done' : 'Change'}</button>}
        </div>
        {open && (
          <>
            <WayRow way="wa" label="WhatsApp" who={to.name} value={at.wa} typed={typed.wa} on={on.wa} onTurn={() => turn('wa')} onType={(v) => setTyped((m) => ({ ...m, wa: v }))} />
            <WayRow way="mail" label="Email" who={to.name} value={at.mail} typed={typed.mail} on={on.mail} onTurn={() => turn('mail')} onType={(v) => setTyped((m) => ({ ...m, mail: v }))} />
            {!ways.some((w) => say[w].trim()) && <p className="mb-0 mt-1 pb-2 text-[0.875rem] leading-snug text-muted">Put in his number or his email. It’s saved for next time.</p>}
            <div className="border-t border-line-2 py-1">
              <SearchSelect label="Who gets it" value={curKey} search={people.length > 6} width={300} searchPlaceholder="Type a name" options={curKey === 'typed' ? [{ key: 'typed', label: to.name }, ...people] : people}
                onChange={(p) => { const m = s.team.find((x) => x.key === p); if (m && p !== curKey) { setTo({ name: m.first, key: m.key as PersonKey, phone: undefined, email: undefined }); setTyped({}) } }}
                onCreate={(x) => { setTo({ name: x.trim(), key: undefined, phone: undefined, email: undefined }); setTyped({}) }} addLabel="Someone else" createLabel={(x) => x}
                trigger={<button type="button" className="min-h-10 text-[0.9375rem] font-semibold text-brand-700 hover:underline" data-day-someone>Someone else gets it</button>} />
            </div>
          </>
        )}
      </div>
      <div role="group" aria-label="The jobs" className="flex flex-col px-3">
        {all.map((r, i) => {
          const yes = !off.includes(r.job.id)
          return (
            <button key={r.job.id} type="button" role="checkbox" aria-checked={yes} onClick={() => flip(r.job.id)} data-day-job={r.job.id}
              className={cn('flex min-h-[3.25rem] w-full items-center gap-3 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-white/60', i > 0 && 'border-t border-white/[.12]')}>
              <Mark on={yes} />
              <FitLine text={r.job.name} className={cn('flex-1 text-[1rem] font-semibold leading-snug', yes ? 'text-ink' : 'text-muted')} />
              <span className="shrink-0 text-[0.875rem] tnum text-muted">{r.sent ? 'He has it' : r.entries.some((e) => e.filling && !e.filling.no) ? 'Filling in' : r.videos > 1 ? `${r.videos} videos` : r.videos ? 'Video' : 'No video'}</span>
            </button>
          )
        })}
      </div>
      {theirs.length > 0 && (
        <div className="px-3" data-day-theirs={share ? 'on' : 'off'}>
          <button type="button" role="switch" aria-checked={share} onClick={() => setTo({ theirs: !share || undefined })} className="flex min-h-11 w-full items-center gap-3 text-left">
            <span className="min-w-0 flex-1 text-[0.9375rem] font-medium text-ink">Send each contractor his job</span>
            <span className={cn('inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition', share ? 'bg-ok-600' : 'bg-white/25')} aria-hidden><span className={cn('h-5 w-5 rounded-full bg-white shadow transition', share && 'translate-x-5')} /></span>
          </button>
          {share && theirs.map(({ r, who }) => { const yes = !skip.includes(r.job.id); return (
            <button key={r.job.id} type="button" role="checkbox" aria-checked={yes} onClick={() => setSkip(yes ? [...skip, r.job.id] : skip.filter((x) => x !== r.job.id))} className="flex min-h-11 w-full items-center gap-3 border-t border-white/[.12] py-1.5 text-left" data-day-their={r.job.id}>
              <Mark on={yes} /><FitLine text={andList(who.map((p) => p.name))} className={cn('flex-1 text-[0.9375rem]', yes ? 'text-ink' : 'text-muted')} /><FitLine text={r.job.name} className="max-w-[45%] text-right text-[0.875rem] text-muted" />
            </button>
          ) })}
        </div>
      )}
    </div>
  )
  return (
    <PoShell level={level} size="est" sideWide onClose={s.close} name={dayLongFull(day)} sub={<span data-day-sub>{was && !more ? was : was ? `${more} more since you sent it` : `${all.length} ${all.length === 1 ? 'job' : 'jobs'} saved, not sent yet`}</span>}
      side={side} top={side} title={`What ${to.name} gets`} tools={<Tabs value={seen} onChange={setSeen} on={on} />} always
      footer={
        <div className="flex w-full items-center justify-end gap-2.5 max-sm:flex-wrap">
          {(why || late > 0) && <span className={cn('mr-auto min-w-0 text-[0.9375rem] leading-snug max-sm:w-full', why ? 'font-medium text-bad-600' : 'text-muted')} data-day-say>{why ? `${why.replace(/\.$/, '')}.` : `${late === 1 ? 'A video is' : `${late} videos are`} still going up${up != null ? `, ${up}%` : ''}. ${to.name} sees ${late === 1 ? 'it' : 'each one'} as soon as it’s there. Keep Tile OS open.`}</span>}
          <Button onClick={s.close} className="max-sm:flex-1">Cancel</Button>
          <SendButton icon={<Send />} disabled={!ready} msg={msg} go={() => void go()} className="max-sm:flex-1" data-day-send>{busy ? 'Sending' : `Send to ${to.name}`}</SendButton>
        </div>
      }>
      {rows.length ? <Gets seen={seen} name={to.name} html={html} goes={goes} phone={good.wa ? say.wa : at.wa} full={to.name} project={goes.project} /> : <div className="flex min-h-40 items-center justify-center text-[0.9375rem] text-muted" data-day-none>{all.length ? 'Pick at least one job.' : 'No job was saved today yet.'}</div>}
    </PoShell>
  )
}
