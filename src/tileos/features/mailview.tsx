/* (Dec 30, Jacob: "are we going to connect all emails?… everything should be in one place") An email, drawn. Its own words, the first of a
 * long one; what came with it; and in the Inbox, a conversation: who it's with on top, every email in order (theirs white, ours blue, the
 * way a job's chat is), which job when nobody can tell, and one box to answer. The answer goes by email, to whoever it was with. */
import * as React from 'react'
import { Archive, ArrowUp, ChevronLeft, ChevronRight, FileText, FolderInput, Lock, Mail as MailIcon, MailMinus, MoreHorizontal, Play, Plus, Users } from 'lucide-react'
import { useStore, meOf } from '@/tileos/store'
import { Avatar, Button } from '@/tileos/components/ui/core'
import { Menu, MenuItem, MenuSep } from '@/tileos/components/ui/overlay'
import { Mic, addSaid } from '@/tileos/components/ui/mic'
import { cn } from '@/tileos/lib/utils'
import { REAL } from '@/tileos/lib/save'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import type { FileRec } from '@/tileos/data/jobs'
import { fileUrl, openFile, showFile, sizeLabel } from '@/tileos/lib/files'
import { useFileSrc } from '@/tileos/lib/mediasrc'
import { isPic, isVid, type WaFile } from '@/lib/wajob'
import { callName } from '@/lib/mailjob'
import { dayOfMs, dayWord, noticeDay, noticeTime } from './messages'
import { ProjectChip } from './formkit'
import { CHAT_BTN } from './wachat'
import { addToTray, emptyTray, sayMail, takeFromTray, useTray, type Att } from './jobchat'
import { Waiting } from './chatatt'
import { answerMail, answerTo, mailChoices, mailNew, mailOut, mailPrivate, mailRec, putMail, readMails, sendMail, unreadMail, whoSays, type Mail, type MailTalk } from './mails'

/** whoever isn't one of ours: the first letters of his name, in the soft blue of an email (WhatsApp's are green) */
export function MailFace({ name, who, size = 40 }: { name: string; who?: PersonKey; size?: number }) {
  if (who && PEOPLE[who]) return <Avatar who={who} size={size} />
  const letters = name.split(/[\s@.]+/).filter((w) => /\p{L}/u.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '@'
  return <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-[#e2eafb] font-semibold text-[#2650cf]" style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }} aria-hidden data-mail-face>{letters}</span>
}

/* ---------------- its words ---------------- */
/** as much of a long one as is worth seeing at once: whole lines, whole words */
export function startOf(t: string): string {
  if (t.length <= 520 && t.split('\n').length <= 11) return t
  const lines = t.split('\n').slice(0, 9).join('\n')
  if (lines.length <= 480) return lines.trimEnd()
  const cut = lines.slice(0, 480)
  return cut.slice(0, Math.max(cut.lastIndexOf('\n'), cut.lastIndexOf('. ') + 1, cut.lastIndexOf(' '))).trimEnd()
}
export function MailWords({ n, light }: { n: Mail; light: boolean }) {
  const [open, setOpen] = React.useState(false), [all, setAll] = React.useState(''), [busy, setBusy] = React.useState(false)
  const body = all || n.mail.body, start = startOf(body), shut = !open && start.length < body.length, more = shut || (!!n.mail.all && !all)
  const read = async () => {
    if (n.mail.all && !all && REAL.files) {
      setBusy(true)
      try { const r = await fetch(await REAL.files.url(n.mail.all)); if (r.ok) setAll(await r.text()) } catch { /* what's here is shown whole */ }
      setBusy(false)
    }
    setOpen(true)
  }
  if (!body) return null
  return (
    <>
      <div className="whitespace-pre-wrap break-words" data-mail-words>{shut ? start : body}</div>
      {more && !(open && !n.mail.all) && !(open && !busy && !all) && <button type="button" onClick={() => void read()} className={cn('mt-0.5 min-h-8 text-[0.875rem] font-semibold', light ? 'text-white underline underline-offset-2' : 'text-brand-700 hover:underline')} data-mail-more>{busy ? 'Getting it' : 'Read all of it'}</button>}
    </>
  )
}

/* ---------------- what came with it ---------------- */
function Pic({ rec, many, more, onClick }: { rec: FileRec; many: boolean; more: number; onClick: () => void }) {
  const src = useFileSrc(rec.thumb ? undefined : rec), vid = isVid(rec.type), cls = cn('block object-cover', many ? 'aspect-square w-[7.5rem]' : 'max-h-[17rem] min-h-[7rem] w-[15rem]')
  return (
    <button type="button" onClick={onClick} aria-label={vid ? 'Play the video' : 'Open the photo'} className="relative overflow-hidden rounded-xl bg-black/10" data-mail-pic={rec.id}>
      {rec.thumb ? <img src={rec.thumb} alt="" className={cls} /> : src ? (vid ? <video src={`${src}#t=0.1`} muted playsInline preload="metadata" className={cls} /> : <img src={src} alt="" className={cls} />) : <span className={cls} />}
      {vid && !more && <span className="pointer-events-none absolute inset-0 flex items-center justify-center"><span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white"><Play className="ml-0.5 h-5 w-5 fill-current" /></span></span>}
      {more > 0 && <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-[1.125rem] font-bold text-white">+{more}</span>}
    </button>
  )
}
export function MailFiles({ n, light }: { n: Mail; light: boolean }) {
  const s = useStore(), m = n.mail
  /* (one that's on its way: the job's own files, by their ids) */
  const recs: FileRec[] = m.atts ? m.atts.map((id) => s.files.find((f) => f.id === id)).filter((f): f is FileRec => !!f) : (m.files || []).map((f: WaFile) => mailRec(s, n, f))
  const pics = recs.filter((r) => isPic(r.type) || isVid(r.type)), docs = recs.filter((r) => !pics.includes(r)), inJob = (r: FileRec) => s.files.some((f) => f.id === r.id && !!s.jobs[f.jobId])
  const look = async (i: number) => { const items = await Promise.all(pics.map(async (r) => ({ id: r.id, kind: isVid(r.type) ? ('video' as const) : ('photo' as const), url: (await fileUrl(r).catch(() => undefined)) || r.thumb, cap: r.name, day: r.at, who: r.by || undefined }))); s.open({ t: 'media', items, index: i }) }
  const box = cn('-mx-1.5 my-0.5 flex w-[17rem] max-w-[calc(100%+0.75rem)] items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition', light ? 'bg-white/15' : 'bg-wash')
  if (!recs.length && !m.big?.length) return null
  return (
    <>
      {pics.length > 0 && <div className={cn('-mx-1.5 my-0.5 grid w-fit gap-1', pics.length > 1 && 'grid-cols-2')} data-mail-pics={pics.length}>{pics.slice(0, 4).map((r, i) => <Pic key={r.id} rec={r} many={pics.length > 1} more={i === 3 ? pics.length - 4 : 0} onClick={() => void look(i)} />)}</div>}
      {docs.map((r) => (
        <button key={r.id} type="button" onClick={() => void (inJob(r) ? showFile(r) : openFile(r))} className={cn(box, light ? 'hover:bg-white/25' : 'hover:bg-wash-2')} data-mail-doc={r.id} data-mail-doc-kind={r.kind}>
          <FileText className={cn('h-6 w-6 shrink-0', light ? 'text-white' : 'text-brand-600')} />
          <span className="min-w-0 flex-1"><span className="block break-words text-[0.875rem] font-semibold leading-snug">{r.name}</span><span className={cn('block text-[0.75rem]', light ? 'text-white/75' : 'text-muted')}>{[r.kind === 'paperwork' && inJob(r) ? 'Tile paperwork' : r.kind === 'plans' && inJob(r) ? 'Plans' : '', r.size ? sizeLabel(r.size) : ''].filter(Boolean).join(' · ')}</span></span>
        </button>
      ))}
      {(m.big || []).map((name) => <div key={name} className={box} data-mail-big><FileText className="h-6 w-6 shrink-0 opacity-60" /><span className="min-w-0 flex-1"><span className="block break-words text-[0.875rem] font-semibold leading-snug">{name}</span><span className={cn('block text-[0.75rem]', light ? 'text-white/75' : 'text-muted')}>Too big to bring in. It’s in your email</span></span></div>)}
    </>
  )
}

/* ---------------- which job ---------------- */
const LINE = 'flex min-h-11 w-full items-center border-t border-line-2 px-3.5 py-2 text-left text-[0.9375rem] transition hover:bg-wash'
/** the ones it may be, one tap: the whole conversation is on it, and what comes in it later */
export function MailWhich({ items, not, onDone, onOut }: { items: Mail[]; /** the one it's on now */ not?: string; onDone?: () => void; /** said it's not about one: it's gone from here */ onOut?: () => void }) {
  const s = useStore(), th = items[0].mail.th, among = mailChoices(s, items).filter((id) => id !== not).slice(0, 4), pick = (id: string) => { if (!id) return; onDone?.(); putMail(th, id) }
  return (
    <div className="mt-1.5 w-[19rem] max-w-full overflow-hidden rounded-2xl bg-pure text-left shadow-[0_0_0_1px_rgba(31,28,22,.08)]" data-mail-which={among.length}>
      <div className="px-3.5 pb-2.5 pt-3 text-[0.9375rem] font-semibold text-ink">Which job is it about?</div>
      {among.map((id) => <button key={id} type="button" onClick={() => pick(id)} className={cn(LINE, 'font-medium text-brand-700')} data-mail-job={id}>{s.jobs[id].name}</button>)}
      <ProjectChip value="" onChange={pick} placeholder={among.length ? 'Another job' : 'Pick the job'} row={cn(LINE, among.length ? 'text-ink-2' : 'font-medium text-brand-700')} />
      {not ? <button type="button" onClick={onDone} className={cn(LINE, 'text-muted')} data-mail-leave>Leave it here</button> : <button type="button" onClick={() => { mailOut(th); onOut?.() }} className={cn(LINE, 'text-muted')} data-mail-none>Not about a job</button>}
    </div>
  )
}

/** ours that isn't with them: on its way, or why it didn't go */
export function MailGot({ n, last }: { n: Mail; last: boolean }) {
  const m = n.mail, to = (m.to || []).map(callName), cc = m.cc?.length || 0
  if (m.us) return last ? <div className="mt-1 flex items-center gap-1 px-1 text-[0.8125rem] leading-snug text-muted"><Lock className="h-3 w-3" />Only us</div> : null
  if (m.state === 'failed') return <div className="mt-1 px-1 text-right text-[0.8125rem] leading-snug text-bad-600" data-mail-failed>It didn’t go. {m.why}{/[.!?]$/.test(m.why || '') ? '' : '.'} <button type="button" onClick={() => void sendMail(n.id)} className="ml-1 min-h-8 font-semibold text-brand-700 hover:underline" data-mail-again>Send again</button></div>
  return last || m.state ? <div className="mt-1 px-1 text-[0.8125rem] leading-snug text-muted" data-mail-to>{`To ${to.slice(0, 2).join(' and ')}${to.length + cc > Math.min(2, to.length) ? ` and ${to.length + cc - Math.min(2, to.length)} more` : ''} · ${m.state ? 'Sending' : 'By email'}`}</div> : null
}

/* ---------------- a conversation, in the Inbox ---------------- */
const clockOf = (min?: number) => (min === undefined ? '' : `${((Math.floor(min / 60) + 11) % 12) + 1}:${String(min % 60).padStart(2, '0')} ${min < 720 ? 'AM' : 'PM'}`)
export function MailThread({ t, onBack, onArchive }: { t: MailTalk; onBack: () => void; onArchive?: () => void }) {
  const s = useStore(), me = meOf(s.role), end = React.useRef<HTMLDivElement>(null), job = t.jobId ? s.jobs[t.jobId] : undefined, [moving, setMoving] = React.useState(false)
  const [news] = React.useState(() => new Set(t.items.filter((n) => mailNew(n, me)).map((n) => n.id)))
  React.useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [t.key, t.items.length])
  React.useEffect(() => { readMails(t.items) }, [t.key, t.items.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const money = t.items.some((n) => n.kind === 'money'), few = !money && t.items.some((n) => !!n.for), theirs = [...t.items].reverse().find((n) => !n.mail.echo), addr = theirs?.mail.from || t.last.mail.to?.[0]?.email
  let day = ''
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-mail-thread={t.key}>
      <div className="flex shrink-0 items-center gap-2.5 border-b border-line-2 bg-white px-4 py-2.5 max-sm:px-3" data-panelbar>
        <button onClick={onBack} aria-label="Back to the inbox" className="inline-flex h-9 shrink-0 items-center gap-0.5 rounded-lg pl-1 pr-2 text-[0.84375rem] font-semibold text-brand-700 transition hover:bg-brand-50 max-sm:-ml-1.5 max-sm:pr-1 lg:hidden"><ChevronLeft className="h-5 w-5 max-sm:h-6 max-sm:w-6" /><span className="max-sm:hidden">Inbox</span></button>
        <MailFace name={t.name} who={t.who} size={40} />
        <span className="min-w-0 flex-1">
          <span className="block break-words text-[1rem] font-semibold leading-snug text-ink" data-mail-name>{t.name}</span>
          {/* (too long for a phone: it breaks after the @, not in the middle of a word) */}
          <span className="block break-words text-[0.78125rem] leading-snug text-muted">{addr && addr !== t.name ? <>{addr.split('@')[0]}@<wbr />{addr.split('@')[1]}</> : 'Email'}</span>
        </span>
        {onArchive && <Button className={CHAT_BTN} icon={<Archive />} onClick={onArchive} aria-label="Archive" data-mail-archive><span className="max-sm:hidden">Archive</span></Button>}
        <Menu align="end" width={248} trigger={<button aria-label="More for this email" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-2 transition hover:bg-wash-2 max-md:h-10 max-md:w-10" data-mail-menu><MoreHorizontal className="h-[1.125rem] w-[1.125rem]" /></button>}>
          <MenuItem icon={<MailIcon className="h-4 w-4" />} onSelect={() => { unreadMail(t.items); onBack() }}>Mark as unread</MenuItem>
          {job && <MenuItem icon={<FolderInput className="h-4 w-4" />} onSelect={() => setMoving(true)} data-mail-move>It’s about another job</MenuItem>}
          {!money && <MenuItem icon={few ? <Users className="h-4 w-4" /> : <Lock className="h-4 w-4" />} onSelect={() => mailPrivate(t.key, !few)} data-mail-private={few ? '1' : '0'}>{few ? 'Everyone on the job sees it' : 'Only the owners see it'}</MenuItem>}
          <MenuSep />
          <MenuItem icon={<MailMinus className="h-4 w-4" />} onSelect={() => { mailOut(t.key); onBack() }} data-mail-out>Not about a job</MenuItem>
        </Menu>
      </div>
      <div className="scroll-soft min-h-0 flex-1 overflow-y-auto bg-[#f3f0ea] px-4 pt-3 max-sm:px-3" data-mail-list>
        {/* what it's about: the job (a tap opens its chat), and its subject */}
        <div className="flex flex-col items-center px-4 pb-1 pt-1 text-center">
          {job && <button type="button" onClick={() => s.open({ t: 'chat', jobId: job.id })} className="inline-flex min-h-8 items-center gap-0.5 px-2 text-[0.8125rem] font-semibold text-forest-700 hover:underline" data-mail-about={job.id}>{job.name}<ChevronRight className="h-3.5 w-3.5" /></button>}
          {t.subject && <div className="break-words text-[1rem] font-semibold leading-snug text-ink" data-mail-subject>{t.subject}</div>}
          {(few || money) && <div className="mt-0.5 flex items-center gap-1 text-[0.8125rem] text-muted" data-mail-few><Lock className="h-3 w-3" />{money ? 'A bill: only accounting and the owners see it' : 'Only the owners see it'}</div>}
        </div>
        {t.items.map((n, i) => {
          const d = dayOfMs(noticeTime(n, 0)), sep = d !== day, ours = !!n.mail.echo, next = t.items[i + 1], who = whoSays(s, n)
          day = d
          return (
            <React.Fragment key={n.id}>
              {sep && <div className="my-3 flex justify-center"><span className="rounded-full bg-white/90 px-3 py-1 text-[0.75rem] font-semibold text-muted shadow-sm">{dayWord(d)}</span></div>}
              <div className={cn('mt-2 flex', ours ? 'justify-end' : 'justify-start')} data-mail-msg={n.id} data-mail-side={ours ? 'ours' : 'theirs'}>
                <div className={cn('flex min-w-0 max-w-[88%] flex-col', ours ? 'items-end' : 'items-start')}>
                  {!(ours && n.mail.by === me) && <div className="mb-1 px-1 text-[0.8125rem] font-semibold text-ink">{who}</div>}
                  <div className={cn('rounded-2xl px-3.5 py-2 text-left text-[0.9375rem] leading-relaxed shadow-[0_0.0625rem_0.0625rem_rgba(28,26,22,.08)]', ours ? (n.mail.us ? 'rounded-br-md bg-[#fbecc6] text-ink' : 'rounded-br-md bg-brand-600 text-white') : 'rounded-bl-md bg-white text-ink', news.has(n.id) && 'ring-2 ring-brand-200')}>
                    <MailWords n={n} light={ours && !n.mail.us} />
                    <MailFiles n={n} light={ours && !n.mail.us} />
                    <div className={cn('mt-0.5 text-right text-[0.75rem] tnum', ours && !n.mail.us ? 'text-white/80' : 'text-faint')}>{clockOf(noticeDay(n).min)}</div>
                  </div>
                  {ours && <MailGot n={n} last={!next?.mail.echo} />}
                </div>
              </div>
            </React.Fragment>
          )
        })}
        {(!job || moving) && <MailWhich items={t.items} not={job?.id} onDone={() => setMoving(false)} onOut={onBack} />}
        <div ref={end} className="h-3" />
      </div>
      <MailReply t={t} />
    </div>
  )
}

const drafts = new Map<string, string>(), NONE: Att[] = []
/** the answer: by email, to whoever it was with */
function MailReply({ t }: { t: MailTalk }) {
  const s = useStore(), key = `mail:${t.key}`, [text, setText] = React.useState(drafts.get(t.key) || ''), area = React.useRef<HTMLTextAreaElement>(null), pick = React.useRef<HTMLInputElement>(null)
  const tray = useTray((x) => x[key]) || NONE, a = answerTo(s, t.items), touch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
  const put = (v: string) => { setText(v); drafts.set(t.key, v) }
  React.useEffect(() => { setText(drafts.get(t.key) || '') }, [t.key])
  React.useLayoutEffect(() => { const el = area.current; if (!el) return; el.style.height = '0px'; el.style.height = `${Math.min(210, el.scrollHeight)}px` }, [text])
  if (!a) return null
  const can = !!text.trim() || tray.length > 0, to = a.to.map(callName).join(' and '), cc = a.cc.map(callName)
  const send = () => { if (!can) return; const words = text, atts = tray; put(''); emptyTray(key); if (t.jobId) void sayMail(t.jobId, t.key, words, atts); else answerMail(t.key, words) }
  const ROUND = 'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition disabled:opacity-40 max-sm:h-11 max-sm:w-11'
  return (
    <div className="shrink-0 border-t border-line-2 bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] pt-2.5 max-sm:px-2.5 max-sm:pt-2" data-mail-reply>
      <p className="mb-1.5 px-1 text-[0.8125rem] leading-snug text-muted" data-mail-goes>{`By email to ${to}${cc.length ? `, copy to ${cc.slice(0, 2).join(' and ')}${cc.length > 2 ? ` and ${cc.length - 2} more` : ''}` : ''}`}</p>
      <div className="rounded-[1.5rem] border border-line bg-pure transition-colors focus-within:border-brand-300">
        {tray.length > 0 && <div className="flex gap-2 overflow-x-auto px-3 pb-1 pt-3">{tray.map((x) => <Waiting key={x.key} a={x} onX={() => takeFromTray(key, x.key)} />)}</div>}
        <div className="flex items-end gap-1 p-1">
          {t.jobId && <><input ref={pick} type="file" multiple className="hidden" aria-label="Files to send" onChange={(e) => { const l = Array.from(e.target.files || []); e.target.value = ''; if (l.length) void addToTray(t.jobId!, l, key) }} data-mail-files />
            <button type="button" onClick={() => pick.current?.click()} aria-label="Add a file" title="Add a file" className={cn(ROUND, 'text-ink-2 hover:bg-black/[.05]')} data-mail-add><Plus className="h-5 w-5" /></button></>}
          <textarea ref={area} value={text} rows={1} onChange={(e) => put(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !touch) { e.preventDefault(); send() } }} aria-label={`Answer ${t.name}`} placeholder={`Write to ${to}`}
            className={cn('scroll-soft min-h-10 min-w-0 flex-1 resize-none bg-transparent px-1 py-[0.5625rem] text-[0.9375rem] leading-snug text-ink outline-none placeholder:text-muted max-sm:min-h-11 max-sm:py-2.5 max-sm:text-[1rem]', !t.jobId && 'pl-3')} data-mail-text />
          {!can && !touch && <Mic bare label="Say it" onText={(v) => put(addSaid(text, v))} className="self-center" />}
          <button type="button" onClick={send} disabled={!can} aria-label={`Send to ${to}`} className={cn(ROUND, 'bg-brand-600 text-white hover:bg-brand-700')} data-mail-send><ArrowUp className="h-5 w-5" strokeWidth={2.5} /></button>
        </div>
      </div>
    </div>
  )
}
