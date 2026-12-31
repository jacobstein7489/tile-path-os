/* (Dec 29, 16:34, Jacob: "what's going to be our source of truth to communicate?… it can get confusion between me, David, and who sent
 * what") A job's chat, drawn: everything said about it, in order. Three colors, and nothing to learn: blue is what we sent them, white
 * is what they wrote, yellow is only us. Whose it is and who got it is under each.
 * (16:57: "The second it becomes a multi-step process, it defeats the purpose") One box, and over it two words: "Only us", where it
 * always starts, and "To Sam". The box and its arrow are the color the message is going to be */
import * as React from 'react'
import { ArrowUp, Ban, ChevronDown, ChevronLeft, Copy, FileText, FolderInput, Forward, ListPlus, Lock, Mail as MailIcon, MailMinus, Play, Plus, Reply, Trash2, Users, Video, X } from 'lucide-react'
import { useStore, meOf, type Store } from '@/tileos/store'
import { Avatar, Button, CloseButton, WIN_TITLE } from '@/tileos/components/ui/core'
import { Menu, MenuItem, MenuSep, Modal, WinCtx } from '@/tileos/components/ui/overlay'
import { Mic, addSaid } from '@/tileos/components/ui/mic'
import { Swatch } from '@/tileos/components/ui/swatch'
import { askDelete } from '@/tileos/components/ui/sure'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import type { ChatMsg, Msg } from '@/tileos/data/messages'
import type { Notice } from '@/tileos/data/work'
import type { FileRec } from '@/tileos/data/jobs'
import { fileUrl, isVideoFile, sizeLabel, useSending } from '@/tileos/lib/files'
import { useFileSrc } from '@/tileos/lib/mediasrc'
import { canRecord } from '@/tileos/lib/reccan'
import { copyText } from '@/tileos/lib/share'
import { AUTO_CAP, Voice, dayOfMs, dayWord, msgGist } from './messages'
import { addToTray, andNames, audNow, audsOf, emptyTray, first, freshAud, fromMine, gotOf, linesOf, onHisWa, onJob, outOf, partOf, passOn, peopleOn, pickAud, reactTo, readJob, say, sayMail, sendOut, takeDown, takeFromTray, THUMBS, useTray, whoSaid, written, type Att, type Aud, type Line } from './jobchat'
import { Waiting } from './chatatt'
import { answerTo, bareSubject, gistOf, mailOut, mailPrivate, partOfMail, talkOf, whoSays, type Mail } from './mails'
import { MailFace, MailFiles, MailGot, MailWhich, MailWords } from './mailview'
import { callName } from '@/lib/mailjob'
import { canWrite, waWords, WaFace } from './wachat'
import { goOwn, ownLink, useHand } from './ownwa'
import { byHand } from '@/lib/wahand'
import { whoByPhone } from './wain'
import { WaFiles, seen as shownFiles } from './wamedia'
import { choicesFor, putInJob } from './wafiles'
import { askStates, LineButton, linePage, lineState } from './waline'
import { useFormReady, useWaForms, loadForms } from './waforms-ui'
import { ProjectChip } from './formkit'

type M = Msg & Partial<ChatMsg>
const clock = (t: number) => { const d = new Date(t), h = d.getUTCHours(); return `${((h + 11) % 12) + 1}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` }

/* ---------------- whose it is ---------------- */
/** out: we sent it to them. in: they wrote it. us: it's only ours */
type Side = 'out' | 'in' | 'us'
export type Whose = { side: Side; right: boolean; key?: PersonKey; name: string; part?: string }
/** what the box is answering: a message, or (Dec 30) an email, that's answered by email */
type Answering = NonNullable<Msg['reply']> & { /** the email's conversation, and who gets it */ mail?: { th: string; to: string } }
/** (17:00) one number on all our phones, and WhatsApp doesn't say which of us wrote it: he starts with his name ("Yakov: …"), or ends
 *  with it, and it's his */
export function signedBy(s: Pick<Store, 'team'>, words: string): PersonKey | undefined {
  const m = /^\s*([\p{L}'’]{2,14})\s*[:,\-–\n]/u.exec(words)?.[1] || /[\n\-–]\s*([\p{L}'’]{2,14})\s*$/u.exec(words)?.[1]
  const k = m && s.team.find((x) => x.role !== 'crew' && x.role !== 'client' && x.status !== 'off' && [x.first, PEOPLE[x.key]?.short].some((n) => (n || '').split(/\s+/)[0].toLowerCase() === m.toLowerCase()))
  return k ? (k.key as PersonKey) : undefined
}
/** …said once: over it, not in front of the words too */
const unsigned = (words: string) => words.replace(/^\s*[\p{L}'’]{2,14}\s*[:,\-–]\s*(?=\S)/u, '')
export function whoseLine(s: Store, l: Line, jobId: string): Whose {
  const me = meOf(s.role)
  if (l.k === 'msg') {
    const m = l.m, name = PEOPLE[m.who]?.short || 'Someone'
    if (s.role === 'client') return { side: m.who === me ? 'out' : 'in', right: m.who === me, key: m.who, name }
    if (m.who === 'gcpp') return { side: 'in', right: false, key: m.who, name: PEOPLE.gcpp?.name || name, part: 'Contractor' }
    return { side: m.to?.length ? 'out' : 'us', right: !!m.to?.length || m.who === me, key: m.who, name }
  }
  if (l.k === 'mail') {
    const m = l.n.mail, key = l.n.by, name = whoSays(s, l.n)
    if (m.echo || m.us) return { side: m.us ? 'us' : 'out', right: !m.us || key === me, key, name, part: 'by email' }
    return { side: 'in', right: false, key, name, part: [partOfMail(s, m), 'by email'].filter(Boolean).join(', ') }
  }
  const w = l.n.wa!
  const who = whoByPhone(s, w.from, w.name), role = who.key ? s.team.find((x) => x.key === who.key)?.role : undefined
  if (w.echo) {
    const key = (w.by as PersonKey | undefined) || signedBy(s, w.body || ''), name = key ? PEOPLE[key]?.short || 'Us' : 'Our WhatsApp'
    /* (Dec 30) from the office's phone to one of ours: that's between us */
    if (who.key && role && role !== 'crew' && role !== 'client') return { side: 'us', right: true, key, name, part: `to ${PEOPLE[who.key]?.short || who.name}, on WhatsApp` }
    return { side: 'out', right: true, key, name }
  }
  /* one of ours, from his own phone: it's only for us */
  if (who.key && role && role !== 'crew') return { side: 'us', right: who.key === me, key: who.key, name: PEOPLE[who.key]?.short || who.name, part: w.fwd ? 'sent this on' : 'on WhatsApp' }
  return { side: 'in', right: false, key: who.key, name: who.name, part: partOf(s, jobId, w.from, who.key) }
}
const SIDE: Record<Side, string> = { out: 'bg-brand-600 text-white', in: 'bg-pure text-ink', us: 'bg-[#fbecc6] text-ink' }
const DIM: Record<Side, string> = { out: 'text-white/75', in: 'text-faint', us: 'text-[#8a7440]' }

/* ---------------- photos, videos, papers ---------------- */
function Pic({ id, video, thumb, many, more, coming, onClick }: { id: string; video: boolean; thumb?: string; many: boolean; more: number; coming?: number | true; onClick: () => void }) {
  const rec = useStore((s) => s.files.find((f) => f.id === id)), small = rec?.thumb || thumb || THUMBS.get(id), src = useFileSrc(small ? undefined : rec)
  const cls = cn('block object-cover', many ? 'aspect-square w-[7.5rem]' : 'max-h-[17rem] min-h-[7rem] w-[15rem]')
  return (
    <button type="button" onClick={onClick} aria-label={video ? 'Play the video' : 'Open the photo'} className="relative overflow-hidden rounded-xl bg-black/10" data-msg-media={id}>
      {small ? <img src={small} alt="" className={cls} /> : src ? (video ? <video src={`${src}#t=0.1`} muted playsInline preload="metadata" className={cls} /> : <img src={src} alt="" className={cls} />) : <span className={cls} />}
      {video && !more && <span className="pointer-events-none absolute inset-0 flex items-center justify-center" data-msg-video><span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white"><Play className="ml-0.5 h-5 w-5 fill-current" /></span></span>}
      {more > 0 && <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-[1.125rem] font-bold text-white">+{more}</span>}
      {coming !== undefined && <span className="pointer-events-none absolute inset-x-1.5 bottom-1.5 rounded-md bg-black/55 px-2 py-0.5 text-center text-[0.75rem] font-medium tnum text-white" data-msg-coming>{coming === true ? 'On its way up' : `${Math.round(coming)}%`}</span>}
    </button>
  )
}
function Pics({ m }: { m: M }) {
  const s = useStore(), up = useSending((x) => x.list), list = m.media || []
  const isVid = (x: NonNullable<Msg['media']>[number], rec?: FileRec) => x.kind === 'video' || (!!rec && isVideoFile(rec))
  const look = async (i: number) => {
    const cap = m.text && !AUTO_CAP.test(m.text) ? m.text : ''
    const items = await Promise.all(list.map(async (x) => { const rec = s.files.find((f) => f.id === x.id), v = isVid(x, rec); return { id: x.id, kind: v ? ('video' as const) : ('photo' as const), url: (rec && (await fileUrl(rec).catch(() => undefined))) || (v ? undefined : rec?.thumb || x.thumb || THUMBS.get(x.id)), cap: cap || (v ? 'Video' : 'Photo'), who: m.who, day: m.date } }))
    s.open({ t: 'media', items, index: i })
  }
  if (!list.length && m.photos?.length) return (
    <div className={cn('-mx-1.5 my-0.5 grid w-fit gap-1', m.photos.length > 1 && 'grid-cols-2')}>
      {m.photos.map((p, i) => <button key={i} type="button" onClick={() => s.open({ t: 'media', items: m.photos!.map((x, k) => ({ id: m.id + k, kind: 'photo', sw: x.sw, cap: x.cap, who: m.who, day: m.date })), index: i })} className="overflow-hidden rounded-xl"><Swatch kind={p.sw} size={120} radius={12} className="!h-[7.5rem] !w-[7.5rem]" /></button>)}
    </div>
  )
  return (
    <div className={cn('-mx-1.5 my-0.5 grid w-fit gap-1', list.length > 1 && 'grid-cols-2')}>
      {list.slice(0, 4).map((x, i) => {
        const rec = s.files.find((f) => f.id === x.id), go = rec ? undefined : up.find((y) => y.id === x.id)
        return <Pic key={x.id} id={x.id} video={isVid(x, rec)} thumb={x.thumb} many={list.length > 1} more={i === 3 ? list.length - 4 : 0} coming={rec || x.thumb ? undefined : go?.pct ?? true} onClick={() => void look(i)} />
      })}
    </div>
  )
}
function Paper({ m, light }: { m: M; light: boolean }) {
  const s = useStore(), f = m.file!
  return (
    <button type="button" onClick={() => s.open({ t: 'file', id: f.id, back: 'Back to the chat' })} className={cn('-mx-1.5 my-0.5 flex w-[15rem] max-w-[calc(100%+0.75rem)] items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition', light ? 'bg-white/15 hover:bg-white/25' : 'bg-black/[.05] hover:bg-black/[.08]')} data-msg-file={f.id}>
      <FileText className="h-6 w-6 shrink-0" />
      <span className="min-w-0 flex-1"><span className="block break-words text-[0.875rem] font-semibold leading-snug">{f.name}</span><span className="block text-[0.75rem] opacity-75">{sizeLabel(f.size)}</span></span>
    </button>
  )
}

/* ---------------- what can be done with one: right-click, press and hold, or the arrow ---------------- */
const QUICK = ['👍', '✅', '❤️', '😂', '🙏', '❓']
function useHold(open: (/** where, in the window (a finger) */ at?: { x: number; y: number }) => void) {
  const t = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined), at = React.useRef({ x: 0, y: 0 }), held = React.useRef(false)
  const stop = () => { clearTimeout(t.current) }
  return {
    /* (its menu is drawn elsewhere, but what's done in it comes by here too: only what's done on the message itself counts) */
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); if ((e.currentTarget as Element).contains(e.target as Node)) open() },
    onTouchStart: (e: React.TouchEvent) => { if (!(e.currentTarget as Element).contains(e.target as Node)) return; held.current = false; at.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; clearTimeout(t.current); t.current = setTimeout(() => { held.current = true; open(at.current) }, 450) },
    onTouchMove: (e: React.TouchEvent) => { if (Math.abs(e.touches[0].clientX - at.current.x) + Math.abs(e.touches[0].clientY - at.current.y) > 10) stop() },
    /* (the finger coming off would be a tap somewhere outside the menu, and close it) */
    onTouchEnd: (e: React.TouchEvent) => { stop(); if (held.current) { e.preventDefault(); setTimeout(() => { held.current = false }, 400) } }, onTouchCancel: () => { stop(); held.current = false },
    /* (the finger coming off isn't a tap on the picture under it. A tap in the menu it opened is one) */
    onClickCapture: (e: React.MouseEvent) => { if (held.current && (e.currentTarget as Element).contains(e.target as Node)) { e.preventDefault(); e.stopPropagation() } },
  }
}

/* ================= the chat ================= */
export function JobChat({ jobId, outside }: { jobId: string; /** the GC's own login */ outside?: boolean }) {
  const s = useStore(), me = meOf(s.role)
  const lines = linesOf(s, jobId, { outside })
  /* what was new when it was opened: the "New" line stays over it */
  const [news] = React.useState(() => { const n = s.seen?.[`${jobId}|${me}`]?.n || 0, ids = new Set(written(s, jobId).slice(n).filter((m) => m.who !== me).map((m) => m.id)); return new Set(lines.filter((l) => (l.k === 'msg' ? ids.has(l.id) : l.fresh)).map((l) => l.id)) })
  const firstNew = lines.findIndex((l) => news.has(l.id))
  const box = React.useRef<HTMLDivElement>(null), end = React.useRef<HTMLDivElement>(null), mark = React.useRef<HTMLDivElement>(null)
  const low = React.useRef(true), was = React.useRef(0)
  const [flash, setFlash] = React.useState(''), [replyTo, setReplyTo] = React.useState<Answering | null>(null), [over, setOver] = React.useState(false), [move, setMove] = React.useState('')
  /* it opens at what's new, else at the end; then it stays with what comes in, unless he's reading further up */
  React.useLayoutEffect(() => {
    if (!was.current && mark.current) { mark.current.scrollIntoView({ block: 'center' }); low.current = false }
    else if (!was.current || low.current || (lines[lines.length - 1]?.k === 'msg' && whoseLine(s, lines[lines.length - 1], jobId).key === me)) end.current?.scrollIntoView({ block: 'end' })
    was.current = lines.length || 1
  }, [lines.length]) // eslint-disable-line react-hooks/exhaustive-deps
  /* a picture comes up, or what's said under the last one gets longer: he stays at the end when he was there */
  const paper = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    const el = paper.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const o = new ResizeObserver(() => { if (low.current) end.current?.scrollIntoView({ block: 'end' }) })
    o.observe(el)
    return () => o.disconnect()
  }, [])
  /* open: what lands in it is read */
  React.useEffect(() => { if (!outside) readJob(jobId) }, [jobId, lines.length, outside])
  React.useEffect(() => { void askStates(s.notices.filter((n) => n.jobId === jobId && n.wa?.sid && Date.now() - Date.parse(n.wa.at || '') < 5 * 864e5).slice(0, 12).map((n) => n.wa!.sid!)) }, [jobId]) // eslint-disable-line react-hooks/exhaustive-deps
  const jump = (id: string) => { document.querySelector(`[data-chat-line="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); setFlash(id); setTimeout(() => setFlash(''), 1400) }
  /* my last one to the others: who has read it */
  const mineLast = [...written(s, jobId)].reverse().find((m) => m.who === me && !m.deleted && !m.to?.length), at = mineLast ? written(s, jobId).indexOf(mineLast) : -1
  const readBy = at < 0 || outside ? [] : s.team.filter((x) => x.key !== me && x.status !== 'off' && x.role !== 'client' && (s.seen?.[`${jobId}|${x.key}`]?.n || 0) > at).map((x) => PEOPLE[x.key as PersonKey]?.short).filter(Boolean)
  /* (Dec 30) an email is answered by email, in the box he writes in anyway: to whoever it was with */
  const answerMailOf = (n: Mail) => { const a = answerTo(s, talkOf(s, n.mail.th)); return a ? () => setReplyTo({ id: n.id, who: (n.by || 'system') as PersonKey, text: (bareSubject(n.mail.subject) || gistOf(n.mail)).slice(0, 90), mail: { th: n.mail.th, to: a.to.map(callName).join(' and ') } }) : undefined }
  /* opened again, a while after: what's written stays between us */
  React.useState(() => freshAud(jobId))
  let day = ''
  return (
    <div className="relative flex h-full min-h-0 flex-col" data-job-chat={jobId} data-panel="chat"
      onDragOver={(e) => { if (Array.from(e.dataTransfer.types).includes('Files')) { e.preventDefault(); setOver(true) } }} onDragLeave={(e) => { if (e.currentTarget === e.target) setOver(false) }}
      onDrop={(e) => { const l = Array.from(e.dataTransfer.files || []); if (!l.length) return; e.preventDefault(); setOver(false); void addToTray(jobId, l) }}>
      <div ref={box} className={cn('scroll-soft min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[#f3f0ea] px-6 pb-3 pt-4 max-sm:px-3', over && 'bg-brand-50')} data-chat-lines
        onScroll={(e) => { const el = e.currentTarget; low.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120 }}>
        <div ref={paper} className="mx-auto w-full max-w-[52rem]">
          {lines.map((l, i) => {
            const d = dayOfMs(l.t), sep = d !== day, w = whoseLine(s, l, jobId), prev = lines[i - 1], next = lines[i + 1]
            day = d
            const same = (x?: Line) => { if (!x || dayOfMs(x.t) !== d || Math.abs(x.t - l.t) > 10 * 60_000) return false; const v = whoseLine(s, x, jobId); return v.side === w.side && v.name === w.name && v.right === w.right && (x.k === 'mail') === (l.k === 'mail') }
            const go = !sep && i !== firstNew && same(prev)
            return (
              <React.Fragment key={l.id}>
                {sep && <div className="my-3 flex justify-center"><span className="rounded-full bg-white/90 px-3 py-1 text-[0.75rem] font-semibold text-muted">{dayWord(d)}</span></div>}
                {i === firstNew && <div ref={mark} className="my-3 flex items-center gap-3 text-[0.8125rem] font-semibold text-brand-700" data-new-line><span className="h-px flex-1 bg-brand-200" />New<span className="h-px flex-1 bg-brand-200" /></div>}
                <One l={l} w={w} jobId={jobId} go={go} last={!same(next) || firstNew === i + 1} ends={!next || whoseLine(s, next, jobId).side !== 'us'} flash={flash === l.id} outside={outside} onJump={jump}
                  readBy={l.k === 'msg' && l.id === mineLast?.id ? readBy : undefined}
                  onReply={l.k === 'mail' ? answerMailOf(l.n) : l.k === 'msg' || !outside ? () => { setReplyTo({ id: l.id, who: (w.key || 'system') as PersonKey, text: (l.k === 'msg' ? msgGist(l.m) : waWords(l.n)).slice(0, 90) }); if (l.k === 'wa' && w.side === 'in') { const p = l.n.wa!.from.replace(/\D/g, '').slice(-10); if (audsOf(s, jobId).some((a) => a.key === p)) pickAud(jobId, p) } } : undefined}
                  subject={l.k === 'mail' && !lines.slice(0, i).some((x) => x.k === 'mail' && x.n.mail.th === l.n.mail.th && dayOfMs(x.t) === d) ? bareSubject(l.n.mail.subject) : undefined}
                  asks={l.k === 'mail' && w.side === 'in' && !lines.slice(i + 1).some((x) => x.k === 'mail' && x.n.mail.th === l.n.mail.th)}
                  moving={move === l.id} onMove={(on) => setMove(on ? l.id : '')} />
              </React.Fragment>
            )
          })}
          {!lines.length && <div className="py-16 text-center text-[0.9375rem] text-muted" data-chat-empty>{outside ? 'Nothing yet. Write to the Cobblestone team below.' : 'Nothing yet. What’s said about this job, here or on WhatsApp, is kept here.'}</div>}
          <div ref={end} />
        </div>
      </div>
      <Box jobId={jobId} outside={outside} replyTo={replyTo} onReplied={() => setReplyTo(null)} />
    </div>
  )
}

function One({ l, w, jobId, go, last, ends, flash, outside, onJump, readBy, onReply, moving, onMove, subject, asks }: { l: Line; w: Whose; jobId: string; /** right after one of the same */ go: boolean; last: boolean; /** what comes after it isn't only ours */ ends: boolean; flash: boolean; outside?: boolean; onJump: (id: string) => void; readBy?: string[]; onReply?: () => void; moving: boolean; onMove: (on: boolean) => void; /** (Dec 30) an email: what it's about, on the first of a day; and nobody answered it yet */ subject?: string; asks?: boolean }) {
  const s = useStore(), me = meOf(s.role), [menu, setMenu] = React.useState(false), [spot, setSpot] = React.useState<{ left: number; top: number }>(), bubble = React.useRef<HTMLDivElement>(null)
  const hold = useHold((at) => { const b = bubble.current?.getBoundingClientRect(); setSpot(at && b ? { left: at.x - b.left, top: at.y - b.top } : undefined); setMenu(true) })
  const m = l.k === 'msg' ? l.m : undefined, n = l.k === 'wa' ? l.n : undefined, e = l.k === 'mail' ? l.n : undefined, light = w.side === 'out'
  const gone = !!m?.deleted, mine = w.key === me, words = m ? (m.text && !AUTO_CAP.test(m.text) && m.text !== m.file?.name ? m.text : '') : ''
  const page = n?.wa?.echo ? linePage(n) : undefined, shown = n ? shownFiles(n) : false, said = n && (!shown || (n.wa!.heard || n.wa!.body || '').trim()) ? (page?.page ? page.words : waWords(n)) : ''
  const text = e ? e.mail.body : m ? words : n?.wa?.echo && !n.wa.by && w.key ? unsigned(said || '') : said || '', time = clock(l.t)
  /* a picture and its words: as wide as the picture */
  const pics = m ? !!(m.media?.length || m.photos?.length) : !!n && shown && (n.wa!.media || []).some((x) => /image|video/.test(x.type || ''))
  const outs = w.side === 'us' && !gone && !outside ? outOf(audsOf(s, jobId)) : []
  const made = (n?.wa?.made || e?.mail.made || []).map((id) => s.tasks.find((t) => t.id === id)).filter((t): t is NonNullable<typeof t> => !!t)
  const items = !gone && !outside && (
    <>
      {m && <div className="flex justify-between px-1 pb-1 pt-0.5" data-chat-react>{QUICK.map((e) => <button key={e} type="button" onClick={() => { reactTo(jobId, m.id, e); setMenu(false) }} className={cn('inline-flex h-9 w-9 items-center justify-center rounded-full text-[1.125rem] transition hover:bg-wash-2', m.reacts?.[e]?.includes(me) && 'bg-brand-50 ring-1 ring-brand-200')}>{e}</button>)}</div>}
      {onReply && <MenuItem icon={<Reply className="h-4 w-4" />} onSelect={onReply} data-chat-reply>{w.side === 'in' ? `Answer ${e ? callName({ email: e.mail.from, name: w.name }) : first(w.name)}` : e ? 'Write again' : 'Reply'}</MenuItem>}
      {outs.map((a) => <MenuItem key={a.key} icon={<Forward className="h-4 w-4" />} onSelect={() => { void passOn(l, jobId, a.to) }} data-chat-pass={a.key}>Send it to {a.to.length > 1 ? a.label : first(a.label)}</MenuItem>)}
      {!!text && <MenuItem icon={<Copy className="h-4 w-4" />} onSelect={() => copyText(text)}>Copy</MenuItem>}
      {!m?.became && (!!text || !!m) && <MenuItem icon={<ListPlus className="h-4 w-4" />} onSelect={() => s.open({ t: 'newtask', jobId, fromMsg: l.id })} data-chat-todo>Make it a to-do</MenuItem>}
      {((n && !n.wa!.msg) || e) && <MenuItem icon={<FolderInput className="h-4 w-4" />} onSelect={() => onMove(true)} data-chat-move>It’s about another job</MenuItem>}
      {e && e.kind !== 'money' && <MenuItem icon={e.for ? <Users className="h-4 w-4" /> : <Lock className="h-4 w-4" />} onSelect={() => mailPrivate(e.mail.th, !e.for)} data-chat-private={e.for ? '1' : '0'}>{e.for ? 'Everyone on the job sees it' : 'Only the owners see it'}</MenuItem>}
      {e && <MenuItem icon={<MailMinus className="h-4 w-4" />} onSelect={() => mailOut(e.mail.th)} data-chat-mail-out>Not about a job</MenuItem>}
      {m && mine && !m.to?.length && <><MenuSep /><MenuItem danger icon={<Trash2 className="h-4 w-4" />} onSelect={() => askDelete('Delete this message?', () => takeDown(jobId, m.id), 'For everyone in the chat')}>Delete</MenuItem></>}
    </>
  )
  const reacts = Object.entries(m?.reacts || {}).filter(([, who]) => who.length)
  return (
    <div className={cn('group flex items-end gap-2 rounded-2xl transition-colors duration-700', w.right && 'flex-row-reverse', go ? 'mt-[0.1875rem]' : 'mt-3', flash && 'bg-brand-100/70')} data-chat-line={l.id} data-chat-side={w.side} data-chat-by={w.key || ''} data-chat-kind={l.k}>
      {!w.right && <span className="w-8 shrink-0 self-start">{!go && (e ? <MailFace name={w.name} who={w.key} size={32} /> : w.key && PEOPLE[w.key] ? <Avatar who={w.key} size={32} /> : <WaFace c={{ name: w.name }} size={32} />)}</span>}
      <div className={cn('flex min-w-0 max-w-[min(34rem,82%)] flex-col', w.right ? 'items-end' : 'items-start')}>
        {/* whose: over the first of a run. Mine says nothing */}
        {!go && !(mine && w.side !== 'in') && <div className="mb-1 flex items-baseline gap-1.5 px-1 text-[0.8125rem]" data-chat-who><span className="font-semibold text-ink">{w.name}</span>{w.part && <span className="text-muted">{w.part}</span>}</div>}
        <div {...hold} ref={bubble} className={cn('relative min-w-[4.5rem] select-text rounded-[1.125rem] px-3 py-1.5 text-left text-[0.9375rem] leading-snug shadow-[0_0.0625rem_0.0625rem_rgba(28,26,22,.07)] max-sm:select-none max-sm:text-[1rem]', pics && 'max-w-[16.5rem]', SIDE[w.side], w.right ? 'rounded-br-md' : 'rounded-bl-md')} data-chat-bubble>
          {m?.reply && !gone && (
            <button type="button" onClick={() => onJump(m.reply!.id)} className={cn('mb-1 block w-full min-w-[9rem] rounded-lg border-l-[0.1875rem] px-2 py-1 text-left', light ? 'border-white/80 bg-white/15' : 'border-forest-500 bg-black/[.05]')}>
              <span className="block text-[0.75rem] font-semibold">{m.reply.who === me ? 'You' : PEOPLE[m.reply.who]?.short || 'They'}</span><span className="block break-words text-[0.8125rem] opacity-85">{m.reply.text}</span>
            </button>
          )}
          {gone ? <span className="flex items-center gap-1.5 italic opacity-80"><Ban className="h-3.5 w-3.5" />Deleted</span> : (
            <>
              {m && (m.media?.length || m.photos?.length ? <Pics m={m} /> : m.audio || m.audioPath ? <Voice m={m} mine={light} /> : null)}
              {m?.file && <Paper m={m} light={light} />}
              {n && shown && <WaFiles list={[n]} name={w.name} ours={light} />}
              {e ? <>{subject && <div className="break-words pb-0.5 font-semibold" data-chat-subject>{subject}</div>}<MailWords n={e} light={light} /><MailFiles n={e} light={light} /></>
                : !!text && <div className="whitespace-pre-wrap break-words" data-chat-words>{text}</div>}
            </>
          )}
          <div className={cn('mt-0.5 text-right text-[0.75rem] tnum', DIM[w.side])} data-chat-time>{e?.for && e.kind !== 'money' ? 'Only the owners · ' : ''}{time}</div>
          {n && page?.page && <LineButton n={n} page={page.page} ours={light} />}
          {/* (a computer: the same menu, from the corner) */}
          {items && <span className={cn('absolute transition-opacity', !spot && 'right-1 top-1', menu && !spot ? '' : 'opacity-0 group-hover:opacity-100 max-lg:pointer-events-none max-lg:opacity-0')} style={spot}>
            <Menu align={w.right ? 'end' : 'start'} width={248} open={menu} onOpenChange={(o) => { setMenu(o); if (!o) setSpot(undefined) }} trigger={<button type="button" aria-label="Message options" className={cn('inline-flex h-7 w-7 items-center justify-center rounded-full', w.side === 'out' ? 'bg-brand-700 text-white' : w.side === 'us' ? 'bg-[#f3dfae] text-ink-2' : 'bg-wash-2 text-ink-2')} data-chat-menu><ChevronDown className="h-4 w-4" /></button>}>{items}</Menu>
          </span>}
        </div>
        {reacts.length > 0 && <div className="relative z-[1] -mt-1.5 flex gap-1 px-2">{reacts.map(([e, who]) => <button key={e} type="button" onClick={() => reactTo(jobId, m!.id, e)} title={who.map((p) => (p === me ? 'You' : PEOPLE[p]?.short || p)).join(', ')} className={cn('inline-flex h-6 items-center gap-1 rounded-full border bg-pure px-1.5 text-[0.8125rem]', who.includes(me) ? 'border-brand-300' : 'border-line')}>{e}{who.length > 1 && <span className="text-[0.75rem] font-semibold tnum text-ink-2">{who.length}</span>}</button>)}</div>}
        {e ? w.right && <MailGot n={e} last={last} /> : !outside && <Under l={l} w={w} jobId={jobId} last={w.side === 'us' ? ends : last} run={last} readBy={readBy} />}
        {/* (an email waits for an answer: one tap, and the box writes back by email) */}
        {asks && onReply && !moving && <button type="button" onClick={onReply} className="mt-0.5 inline-flex min-h-8 items-center gap-1.5 px-1 text-[0.8125rem] font-semibold text-brand-700 hover:underline" data-chat-answer={l.id}><Reply className="h-3.5 w-3.5" />Answer by email</button>}
        {made.map((t) => <button key={t.id} type="button" onClick={() => s.open({ t: 'task', id: t.id })} className="mt-1 inline-flex max-w-full items-center gap-1.5 px-1 text-left text-[0.8125rem] font-semibold text-forest-700 hover:underline" data-chat-made={t.id}><ListPlus className="h-3.5 w-3.5 shrink-0" /><span className="min-w-0 break-words">{t.title}</span></button>)}
        {moving && n && <MoveTo n={n} jobId={jobId} onDone={() => onMove(false)} />}
        {moving && e && <MailWhich items={talkOf(s, e.mail.th)} not={jobId} onDone={() => onMove(false)} />}
      </div>
    </div>
  )
}

/** under the last of a run: who got it and how far it got, or that it's only ours. One that isn't with him says so, with what to do */
function Under({ l, w, jobId, last, run, readBy }: { l: Line; w: Whose; jobId: string; last: boolean; /** the last one of his before someone else's */ run: boolean; readBy?: string[] }) {
  const s = useStore(), [busy, setBusy] = React.useState(false)
  const LOW = 'mt-1 px-1 text-[0.8125rem] leading-snug text-muted'
  if (l.k === 'wa') {
    const n = l.n, to = first(whoByPhone(s, n.wa!.from, n.wa!.name).name)
    if (w.side !== 'out') return null
    if (n.wa!.failed) return <div className={cn(LOW, 'text-right text-bad-600')} data-chat-missed>It didn’t reach {to}. {n.wa!.failed}</div>
    return last ? <div className={LOW} data-chat-to>{['To ' + to, lineState(n)].filter(Boolean).join(' · ')}</div> : null
  }
  if (l.k === 'mail') return null
  const m = l.m
  if (m.deleted) return null
  if (w.side === 'us') {
    /* (Dec 30) whoever of us gets it on his own WhatsApp: that he has it, or that he read it */
    const his = onHisWa(s, jobId, m.id), seen = Array.from(new Set([...(readBy || []), ...his.filter((x) => x.at === 'read').map((x) => x.name)])), sent = his.filter((x) => x.at === 'sent' && !seen.includes(x.name)).map((x) => x.name), waits = his.filter((x) => x.at === 'waits' && !seen.includes(x.name)).map((x) => x.name)
    const more = [seen.length && `Seen by ${seen.join(', ')}`, sent.length && `Sent to ${andNames(sent)} on WhatsApp`, waits.length && `${andNames(waits)} gets it when he answers on WhatsApp`].filter(Boolean)
    return last || readBy?.length || (run && more.length) ? <div className={cn(LOW, 'flex items-center gap-1')} data-chat-us><Lock className="h-3 w-3 shrink-0" />{['Only us', ...more].join(' · ')}</div> : null
  }
  if (w.side !== 'out' || !m.to?.length) return null
  const hand = byHand(s.rules), got = gotOf(s, m), bad = got.filter((x) => x.bad), good = got.filter((x) => !x.bad)
  const words = Array.from(new Set(good.map((x) => x.word)))
  const act = async (f: () => Promise<unknown>) => { setBusy(true); await f().catch(() => undefined); setBusy(false) }
  return (
    <>
      {good.length > 0 && (last || !!bad.length || words.includes('Sending')) && <div className={LOW} data-chat-to>{words.length === 1 ? [`To ${good.map((x) => x.name).join(' and ')}`, words[0]].filter(Boolean).join(' · ') : good.map((x) => `To ${x.name} · ${x.word}`).join(', ')}</div>}
      {bad.length > 0 && (
        <div className={cn(LOW, 'text-right', hand ? 'text-ink-2' : 'text-bad-600')} data-chat-missed>
          {hand ? <>Not sent to {bad.map((x) => x.name).join(' and ')} yet.</> : <>{bad.map((x) => x.name).join(' and ')} {bad.length > 1 ? 'don’t' : 'doesn’t'} have it yet. {bad[0].bad}{/[.!?]$/.test(bad[0].bad || '') ? '' : '.'}</>}
          <span className="mt-1 flex flex-wrap justify-end gap-2">
            {!hand && !bad.every((x) => x.own) && <Button size="sm" disabled={busy} onClick={() => void act(() => sendOut([m.id]))} data-chat-again>Send again</Button>}
            <Button size="sm" variant="primary" disabled={busy} onClick={() => void act(() => fromMine(m.id))} data-chat-mine>{hand ? 'Send on WhatsApp' : 'Send it from my WhatsApp'}</Button>
          </span>
        </div>
      )}
    </>
  )
}
/** a WhatsApp that's in the wrong job's chat: the ones it may be, one tap */
function MoveTo({ n, jobId, onDone }: { n: Notice; jobId: string; onDone: () => void }) {
  const s = useStore(), among = choicesFor(s, n).filter((id) => id !== jobId).slice(0, 4), LINE = 'flex min-h-11 w-full items-center border-t border-line-2 px-3.5 py-2 text-left text-[0.9375rem] transition hover:bg-wash'
  const pick = (id: string) => { onDone(); if (id) putInJob([n], id) }
  return (
    <div className="mt-1.5 w-[18rem] max-w-full overflow-hidden rounded-2xl bg-pure text-left shadow-[0_0_0_1px_rgba(31,28,22,.08)]" data-chat-moving>
      <div className="px-3.5 pb-2.5 pt-3 text-[0.9375rem] font-semibold text-ink">Which job is it about?</div>
      {among.map((id) => <button key={id} type="button" onClick={() => pick(id)} className={cn(LINE, 'font-medium text-brand-700')} data-chat-job={id}>{s.jobs[id].name}</button>)}
      <ProjectChip value="" onChange={pick} placeholder={among.length ? 'Another job' : 'Pick the job'} row={cn(LINE, 'text-ink-2')} />
      <button type="button" onClick={onDone} className={cn(LINE, 'text-muted')}>Leave it here</button>
    </div>
  )
}

/* ---------------- the box ---------------- */
const TEXTS = new Map<string, string>()
const ROUND = 'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition max-sm:h-11 max-sm:w-11'
function Box({ jobId, outside, replyTo, onReplied }: { jobId: string; outside?: boolean; replyTo: Answering | null; onReplied: () => void }) {
  const s = useStore(), [text, setText] = React.useState(TEXTS.get(jobId) || ''), [, again] = React.useReducer((x: number) => x + 1, 0)
  const tray = useTray((x) => x[jobId]) || NONE, area = React.useRef<HTMLTextAreaElement>(null), pickRef = React.useRef<HTMLInputElement>(null)
  const auds = audsOf(s, jobId), aud = audNow(jobId, auds), mail = replyTo?.mail, us = !mail && (outside || aud.as === 'us')
  const put = (v: string) => { setText(v); TEXTS.set(jobId, v) }
  const touch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
  const type = () => requestAnimationFrame(() => area.current?.focus())
  React.useEffect(() => { if (replyTo) area.current?.focus() }, [replyTo])
  /* (as tall as what's in it) */
  React.useLayoutEffect(() => { const el = area.current; if (!el) return; el.style.height = '0px'; el.style.height = `${Math.min(168, el.scrollHeight)}px` }, [text])
  /* more than a day since they wrote, and nothing Meta approved to write first with: it goes from our own phone. Said before, not after */
  /* (Dec 30) WhatsApp goes by hand (lib/wahand): the arrow opens his chat with it written. Something added, or two of them: the small window */
  const hand = useHand(), one = hand && !mail && !outside && aud.to.length === 1 && !tray.length ? aud.to[0] : undefined
  const late = mail || hand ? [] : aud.to.filter((x) => !canWrite(s, x.p)), known = useWaForms((x) => !!x.forms), ready = useFormReady('update')
  React.useEffect(() => { if (late.length) void loadForms() }, [late.length])
  const mine = late.length > 0 && known && !(ready && tray.length > 0)
  const can = !!text.trim() || tray.length > 0
  const msg = one && text.trim() ? { name: one.name, phone: one.p, text: onJob(s, jobId, text.trim()) } : undefined
  const send = (opened?: boolean) => {
    if (!can) return
    const atts = tray, words = text
    put(''); emptyTray(jobId); onReplied()
    if (mail) { void sayMail(jobId, mail.th, words, atts); return type() }
    if (!outside) pickAud(jobId, aud.key)
    void say(jobId, words, { to: outside ? [] : aud.to, reply: replyTo || undefined, atts, opened })
    type()
  }
  const go = cn(ROUND, us && !outside ? 'bg-[#e2b33f] text-[#3d2f08] hover:bg-[#d6a632]' : 'bg-brand-600 text-white hover:bg-brand-700')
  return (
    <div className="shrink-0 border-t border-line-2 bg-white px-6 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] pt-2.5 max-sm:px-2.5 max-sm:pt-2" data-chat-box={outside ? 'gc' : mail ? 'mail' : aud.key} data-chat-as={mail ? 'mail' : aud.as}>
      <div className="mx-auto w-full max-w-[52rem]">
        {!outside && <Who jobId={jobId} auds={auds} aud={aud} mail={mail?.to} onPick={(k) => { if (mail) onReplied(); pickAud(jobId, k); again(); type() }} />}
        {mine && <p className="mb-2 px-1 text-[0.8125rem] leading-snug text-muted" data-chat-late>{late.map((x) => first(x.name)).join(' and ')} last wrote more than a day ago, so this one goes from your own WhatsApp.</p>}
        <div className={cn('rounded-[1.5rem] border transition-colors focus-within:border-brand-300', us && !outside ? 'border-[#ecd9a4] bg-[#fdf5df] focus-within:border-[#dcbd68]' : 'border-line bg-pure')}>
          {replyTo && (
            <div className="flex items-center gap-2 border-b border-line-2 px-4 py-2 text-[0.8125rem]" data-replying>
              <Reply className="h-4 w-4 shrink-0 text-ink-2" /><span className="min-w-0 flex-1 truncate text-ink-2 [text-overflow:clip]">{replyTo.text}</span>
              <button type="button" onClick={onReplied} aria-label="Don’t reply" className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-black/[.05]"><X className="h-4 w-4" /></button>
            </div>
          )}
          {tray.length > 0 && <div className="flex gap-2 overflow-x-auto px-3 pb-1 pt-3" data-chat-tray={tray.length}>{tray.map((a) => <Waiting key={a.key} a={a} onX={() => takeFromTray(jobId, a.key)} />)}</div>}
          <div className="flex items-end gap-1 p-1">
            <input ref={pickRef} type="file" multiple className="hidden" aria-label="Photos, videos and files" onChange={(e) => { const l = Array.from(e.target.files || []); e.target.value = ''; if (l.length) void addToTray(jobId, l) }} data-chat-files />
            <button type="button" onClick={() => pickRef.current?.click()} aria-label="Add a photo, a video or a file" title="Add a photo, a video or a file" className={cn(ROUND, 'text-ink-2 hover:bg-black/[.05]')} data-chat-add><Plus className="h-5 w-5" /></button>
            <textarea ref={area} value={text} rows={1} onChange={(e) => put(e.target.value)} onPaste={(e) => { const l = Array.from(e.clipboardData?.files || []); if (l.length) { e.preventDefault(); void addToTray(jobId, l) } }}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !touch && !e.nativeEvent.isComposing) { e.preventDefault(); if (msg) goOwn(msg); send(!!msg) } if (e.key === 'Escape' && replyTo) { e.stopPropagation(); onReplied() } }}
              aria-label="Message" placeholder={outside ? 'Write to the Cobblestone team' : mail ? `Write to ${mail.to}` : us ? 'Write to the team' : `Write to ${aud.to.length > 1 ? aud.label : first(aud.label)}`} className="scroll-soft min-h-10 min-w-0 flex-1 resize-none bg-transparent px-1 py-[0.5625rem] text-[0.9375rem] leading-snug text-ink outline-none placeholder:text-muted max-sm:min-h-11 max-sm:py-2.5 max-sm:text-[1rem]" data-chat-text />
            {!can && !touch && <Mic bare label="Say it" onText={(t) => put(addSaid(text, t))} className="self-center" />}
            {msg
              ? <a href={ownLink(msg)} target="_blank" rel="noopener" onClick={() => send(true)} aria-label={`Send to ${aud.label} on WhatsApp`} title="His WhatsApp opens with this written" className={go} data-chat-send data-send-wa><ArrowUp className="h-5 w-5" strokeWidth={2.5} /></a>
              : can
              ? <button type="button" onClick={() => send()} aria-label={mail ? `Send to ${mail.to} by email` : us ? 'Send' : `Send to ${aud.label}`} className={go} data-chat-send><ArrowUp className="h-5 w-5" strokeWidth={2.5} /></button>
              : !mail && canRecord() && <button type="button" onClick={() => s.open({ t: 'video', jobId, from: 'Message', chat: true })} aria-label="Film it" title="Film it" className={go} data-chat-film><Video className="h-5 w-5" /></button>}
          </div>
        </div>
      </div>
    </div>
  )
}
/** who gets it: between us, where it always starts, or to him. A few outside: the one it's on, and a tap on him again for the others */
function Who({ jobId, auds, aud, mail, onPick }: { jobId: string; auds: Aud[]; aud: Aud; /** (Dec 30) an email is being answered: who gets it */ mail?: string; onPick: (key: string) => void }) {
  const s = useStore(), who = peopleOn(s, jobId), out = auds.filter((a) => a.as !== 'us'), us = aud.as === 'us', [last, setLast] = React.useState('')
  /* (answering an email: the two others are a tap away, and it's what's on) */
  const on = !mail, him = !us ? aud : out.find((a) => a.key === last) || outOf(auds)[0]
  const TAB = 'inline-flex h-8 min-w-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[0.875rem] font-semibold transition-colors max-sm:h-10 max-sm:px-3.5'
  const to = him && `To ${him.to.length > 1 ? him.label : first(him.label)}`
  const face = (a: Aud) => (a.as === 'crew' ? <CrewFace name={a.label} size={26} /> : <WaFace c={{ name: a.label.replace(/ and /, ' ') }} size={26} />)
  return (
    <div className="mb-2 flex items-center gap-1" role="group" aria-label="Who gets it">
      <button type="button" aria-pressed={on && us} onClick={() => onPick('us')} className={cn(TAB, on && us ? 'bg-[#f7e3ac] text-[#5c4710]' : 'text-muted hover:bg-wash hover:text-ink')} data-chat-us-tab={on && us ? '1' : '0'}><Lock className="h-3.5 w-3.5" />Only us</button>
      {mail && <span className={cn(TAB, 'order-last bg-brand-600 text-white')} data-chat-mail-tab><MailIcon className="h-3.5 w-3.5" />To {mail} by email</span>}
      {him && (on && !us && out.length > 1
        ? (
          <Menu align="start" width={264} trigger={<button type="button" aria-pressed className={cn(TAB, 'bg-brand-600 text-white hover:bg-brand-700')} data-chat-to-tab="1">{to}<ChevronDown className="h-4 w-4" /></button>}>
            {out.map((a) => <MenuItem key={a.key} icon={<span className="-mx-1 inline-flex">{face(a)}</span>} hint={a.hint} checked={a.key === aud.key} onSelect={() => { setLast(a.key); onPick(a.key) }} data-chat-to-pick={a.key}>{a.label}</MenuItem>)}
            {who.noPhone && <><MenuSep /><MenuItem icon={<Plus className="h-4 w-4" />} hint="There’s no number for him yet" onSelect={() => s.open({ t: 'installerwin', jobId })} data-chat-add-crew>Add {PEOPLE[who.noPhone]?.short}’s phone</MenuItem></>}
          </Menu>
        )
        : <button type="button" aria-pressed={on && !us} onClick={() => { setLast(him.key); onPick(him.key) }} className={cn(TAB, on && !us ? 'bg-brand-600 text-white' : 'text-muted hover:bg-wash hover:text-ink')} data-chat-to-tab={on && !us ? '1' : '0'}>{to}</button>)}
      {!mail && !who.gc.length && !!s.jobs[jobId]?.clientId && <button type="button" onClick={() => s.open({ t: 'customer', id: s.jobs[jobId]?.clientId })} className={cn(TAB, 'text-muted hover:bg-wash hover:text-ink')} data-chat-add-gc><Plus className="h-4 w-4" />Contractor’s phone</button>}
    </div>
  )
}
const NONE: Att[] = []
function CrewFace({ name, size }: { name: string; size: number }) { const k = (Object.keys(PEOPLE) as PersonKey[]).find((x) => PEOPLE[x]?.name === name || PEOPLE[x]?.short === name); return k ? <Avatar who={k} size={size} /> : <WaFace c={{ name }} size={size} /> }
/** in its own window (a phone: the whole screen, its name on the green; from a line in a list) */
export function ChatModal({ jobId, level }: { jobId: string; level: number }) {
  const s = useStore(), job = s.jobs[jobId]
  /* (an installer's own login has no part in it: what's said there is ours) */
  if (!job || s.role === 'crew') return null
  return (
    <Modal level={level} size="lg" tall ownHead onClose={s.close} title={job.name} header={<Head name={job.name} who={whoSaid(s, jobId)} />} bodyClass="overflow-hidden">
      <JobChat jobId={jobId} outside={s.role === 'client'} />
    </Modal>
  )
}
function Head({ name, who }: { name: string; who: string }) {
  const win = React.useContext(WinCtx)
  return (
    <>
      <div className="on-green flex items-center gap-1.5 bg-forest-700 pb-3 pl-2 pr-4 pt-[max(0.625rem,env(safe-area-inset-top,0px))] sm:hidden" data-chat-top>
        <button type="button" onClick={() => (win?.slide ? win.slide() : win?.close())} aria-label={win?.back ? 'Back' : 'Close'} className="inline-flex h-11 w-10 shrink-0 items-center justify-center rounded-full text-ink" {...(win?.back ? { 'data-back': '' } : { 'data-close': '' })} data-page-back><ChevronLeft className="h-6 w-6" /></button>
        <span className="min-w-0 flex-1"><span className="block break-words font-display text-[1.1875rem] font-bold leading-[1.2] tracking-[-0.02em] text-ink">{name}</span><span className="block break-words text-[0.875rem] leading-snug text-muted">{who}</span></span>
      </div>
      <div className="flex min-h-[4.5rem] items-center gap-4 border-b border-line-2 px-6 py-3 max-sm:hidden">
        {win?.back && <button type="button" onClick={win.close} aria-label="Back" title="Back" data-back className="-ml-2 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-2 transition hover:bg-wash-2 hover:text-ink"><ChevronLeft className="h-5 w-5" /></button>}
        <span className="min-w-0 flex-1"><span className={cn(WIN_TITLE, 'block break-words')}>{name}</span><span className="block break-words text-[0.875rem] text-muted">{who}</span></span>
        {!win?.back && win && <CloseButton onClick={win.close} />}
      </div>
    </>
  )
}
