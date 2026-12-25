/* (Dec 8) A list to send. For an installer (a sub — the installer's own window): what's still open on each of his
 * projects — the rooms not finished, the touch-ups, what's his to do — and when each is due (his project's finish), in
 * words for WhatsApp; he's asked to say when each will be done. For someone on the team: what they still have to do by
 * a day, and what they've done since — in their Inbox, kept up to date. Copy: the same list in words */
import * as React from 'react'
import { Check, Copy, ExternalLink, Link2, Play, Plus, Send, Smartphone } from 'lucide-react'
import { useStore, meOf, type Store } from '@/tileos/store'
import { Modal } from '@/tileos/components/ui/overlay'
import { Button } from '@/tileos/components/ui/core'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import { TODAY, addDays, dow, md, dayShort, daysBetween, isoFromLabel } from '@/tileos/lib/today'
import { cn } from '@/tileos/lib/utils'
import { showPop } from '@/tileos/lib/pop'
import { REAL } from '@/tileos/lib/save'
import type { SentList } from '@/lib/listtypes'
import { showFile, isVideoFile, fileUrl } from '@/tileos/lib/files'
import { renderList, type ListJob, type ListMedia } from '@/lib/listpage'
import type { FileRec } from '@/tileos/data/jobs'
import { plateOf, didOf, cleanTitle, roleOfPerson, type PlateItem } from './mytasks'
import { todoOf } from './stepwin'
import { CREWS, crewInfo } from '@/tileos/data/model'
import { roomPct, surfacePct } from '@/tileos/data/jobs'
import { installerOf } from './upcoming'
import { punchDue } from './touchups'
import { takesTile } from './steps'

/* ================= an installer's list: what's still open on his projects, and when ================= */
export type SubLine = { key: string; /** (Dec 8) a room still to install, a touch-up, or a to-do of his */ kind: 'room' | 'touch' | 'todo'; what: string; /** where in the house (a touch-up) */ where?: string; when?: string; late?: boolean; open: { t: string; [k: string]: unknown }; /** a touch-up's photos and videos (their ids) */ media?: string[]; /** the touch-up's id — he ticks it on his page */ punch?: string }
export type SubJob = { jobId: string; name: string; address?: string; finish?: string; lines: SubLine[] }
/** words start with a capital ("Girls bath…", not "girls bath…") */
const cap = (x: string) => (x ? x.charAt(0).toUpperCase() + x.slice(1) : x)
const ACTIVE = ['scheduled', 'installation', 'punch']
/** a touch-up still to fix (not fixed and waiting to be checked, not checked) */
const toFix = (p: { status: string }) => p.status === 'open' || p.status === 'working'
/** his projects (he's their installer, or a touch-up there is his — on any project: given to him from a few houses),
 *  each with what's still open there */
export function subListOf(s: Store, who: PersonKey): SubJob[] {
  const jobs = Object.values(s.jobs).filter((j) => (ACTIVE.includes(j.stage) && !j.hold && (installerOf(s, j) === who || j.crew === who)) || s.punch.some((p) => p.jobId === j.id && p.owner === who && toFix(p)))
  return jobs.map((j) => {
    const lines: SubLine[] = []
    /* the rooms not finished yet: what's left in each (its walls and floors) */
    if (j.stage !== 'punch' && (installerOf(s, j) === who || j.crew === who)) {
      ;(s.rooms[j.id] || []).forEach((r) => {
        const left = r.surfaces.filter((x) => takesTile(x.name) && surfacePct(x) < 100)
        if (!left.length) return
        const pct = roomPct(r)
        lines.push({ key: `r:${r.name}`, kind: 'room', what: `${r.name}: ${left.map((x) => x.name.toLowerCase()).join(', ')}${pct > 0 ? ` (${pct}% done)` : ''}`, open: { t: 'room', jobId: j.id, room: r.name } })
      })
    }
    /* the touch-ups that are his (or nobody's yet, on his project) */
    s.punch.filter((p) => p.jobId === j.id && toFix(p) && (p.owner === who || (!p.owner && (installerOf(s, j) === who || j.crew === who)))).forEach((p) => {
      const d = punchDue(p)
      lines.push({ key: `p:${p.id}`, kind: 'touch', what: cap(p.text.trim()), where: p.where && p.where !== 'To place' ? p.where : undefined, when: d?.text, late: d?.late, open: p.taskId ? { t: 'task', id: p.taskId } : { t: 'job', id: j.id }, media: p.media?.length ? p.media : undefined, punch: p.id })
    })
    /* what's his to do there */
    s.tasks.filter((t) => t.jobId === j.id && t.owner === who && t.state === 'now').forEach((t) => {
      const iso = isoFromLabel(t.due)
      lines.push({ key: `t:${t.id}`, kind: 'todo', what: cap(cleanTitle(t.short || t.title, j)), when: iso ? (iso === TODAY ? 'Today' : dayShort(iso)) : undefined, late: !!iso && iso < TODAY, open: { t: 'task', id: t.id } })
    })
    const fin = isoFromLabel(j.dates?.finish)
    return { jobId: j.id, name: j.name, address: j.address && j.address !== j.name ? j.address : undefined, finish: fin ? md(fin) : undefined, lines }
  }).filter((x) => x.lines.length)
}
/** when, in a few words: "today", "by Sun", "was due Dec 3" */
const whenWords = (l: SubLine) => (!l.when ? '' : l.late ? `was due ${l.when.replace(/^Was due /i, '')}` : /^today$/i.test(l.when) ? 'today' : `by ${l.when}`)
/** his list in words, for WhatsApp. (Dec 8) The link to his own list first (each one with its photos and videos, and
 *  Done to tap when it's finished), then each project in bold and what's still open on it — what's still to install,
 *  the touch-ups, his to-dos (a project with one kind says it after its name, not over every line) — and when will each
 *  be done */
export function subWords(name: string, jobs: SubJob[], link?: string): string {
  if (!jobs.length) return `Hi ${name}, nothing’s open on your jobs right now. Thank you!`
  const out = [`Hi ${name}, here’s what’s still open on your jobs.`]
  if (link) out.push(`Your list, with the photos and videos. Tap Done on each one when it’s finished:`, link)
  jobs.forEach((j) => {
    const kinds = (['room', 'touch', 'todo'] as const).map((k) => ({ k, ls: j.lines.filter((l) => l.kind === k) })).filter((g) => g.ls.length)
    const one = kinds.length === 1 ? kinds[0] : null
    const says = !one ? '' : one.k === 'room' ? ' · still to install' : one.k === 'touch' ? ` · ${one.ls.length === 1 ? 'touch-up' : 'touch-ups'}` : ''
    out.push('', `*${j.name}*${says}${j.finish ? ` · finish by ${j.finish}` : ''}`)
    kinds.forEach((g) => {
      if (!one) out.push(g.k === 'room' ? 'Still to install:' : g.k === 'touch' ? 'Touch-ups:' : 'To do:')
      g.ls.forEach((l) => { const w = whenWords(l); out.push(`• ${l.what}${l.where ? ` (${l.where})` : ''}${w ? ` · ${w}` : ''}`) })
    })
  })
  out.push('', 'When will each be done? Please let me know.')
  return out.join('\n')
}
/** (Dec 8) what's on his page (the link): his list as it's sent — the page reads each touch-up's photos, videos and
 *  whether it's done from the company's records when he opens it */
export function sentListOf(name: string, jobs: SubJob[]): SentList {
  return { name, jobs: jobs.map((j) => ({ jobId: j.jobId, name: j.name, address: j.address, finish: j.finish, lines: j.lines.map((l) => ({ kind: l.kind, what: l.what, where: l.where, when: whenWords(l) || undefined, late: l.late || undefined, punch: l.punch })) })) }
}
const isCrew = (who: string) => (CREWS as string[]).includes(who)

/** the days it can be by: today, this Friday, next Friday, two weeks */
export function byPicks(): { key: string; label: string; iso: string }[] {
  let fri = TODAY
  while (dow(fri) !== 5) fri = addDays(fri, 1)
  return [
    { key: 'today', label: 'Today', iso: TODAY },
    { key: 'week', label: 'This week', iso: fri },
    { key: 'next', label: 'Next week', iso: addDays(fri, 7) },
    { key: '2w', label: 'Two weeks', iso: addDays(TODAY, 14) },
  ]
}
/** this week's Monday: what's done since then is on the list */
const mondayOf = (iso: string) => { let d = iso; while (dow(d) !== 1) d = addDays(d, -1); return d }

export type ListItem = { key: string; title: string; job: string; iso?: string; late: boolean; open: { t: string; [k: string]: unknown } }
/** what someone still has to do by a day: their to-dos and their steps — late, due by then, and (to-dos) with no day yet */
export function listFor(s: Store, who: PersonKey, by: string): ListItem[] {
  const plate = plateOf(s, roleOfPerson(s, who), who)
  const out: ListItem[] = []
  plate.forEach((x: PlateItem) => {
    const late = x.b === 'overdue' || (!!x.iso && x.iso < TODAY)
    if (x.kind === 'task' && x.t) {
      const t = x.t
      if (t.state === 'done' || (t.state === 'later' && !(x.iso && x.iso <= by))) return
      if (x.iso && x.iso > by && !late) return
      out.push({ key: t.id, title: cleanTitle(t.short || t.title, s.jobs[t.jobId]), job: s.jobs[t.jobId]?.name || 'Company', iso: x.iso, late, open: { t: 'task', id: t.id } })
    } else if (x.kind === 'step' && x.v && x.job) {
      if (!x.iso && x.v.state !== 'bad') return
      if (x.iso && x.iso > by && !late) return
      out.push({ key: x.key, title: todoOf(x.v), job: x.job.name, iso: x.iso, late, open: { t: 'step', jobId: x.job.id, k: x.v.key } })
    }
  })
  /* late first (the oldest first), then by the day, then what has no day */
  return out.sort((a, b) => Number(b.late) - Number(a.late) || (a.iso || '9999').localeCompare(b.iso || '9999'))
}
const dayWords = (it: ListItem) => !it.iso ? '' : it.late ? `${daysBetween(it.iso, TODAY)} ${daysBetween(it.iso, TODAY) === 1 ? 'day' : 'days'} late` : it.iso === TODAY ? 'Today' : dayShort(it.iso)
/** each project's together, in the order their first one comes; what has no day at the end */
function byJob(items: ListItem[]): { job: string; items: ListItem[] }[] {
  const dated = items.filter((x) => x.iso)
  const out: { job: string; items: ListItem[] }[] = []
  dated.forEach((x) => { const g = out.find((y) => y.job === x.job); if (g) g.items.push(x); else out.push({ job: x.job, items: [x] }) })
  const noDay = items.filter((x) => !x.iso)
  if (noDay.length) out.push({ job: 'No day yet', items: noDay })
  return out
}
/** the list in words, for a text or WhatsApp */
export function listWords(name: string, byLabel: string, items: ListItem[], done: { title: string }[]): string {
  const lines = [`${name}, here’s your list ${byLabel === 'Today' ? 'for today' : `by ${byLabel}`}:`]
  byJob(items).forEach((g) => {
    lines.push('', g.job)
    g.items.forEach((x) => lines.push(`• ${x.title}${x.iso ? ` (${x.late ? `late, was ${md(x.iso)}` : x.iso === TODAY ? 'today' : dayShort(x.iso)})` : ''}`))
  })
  if (!items.length) lines.push('', 'Nothing left to do.')
  if (done.length) { lines.push('', `Done: ${done.length}`); done.forEach((d) => lines.push(`✓ ${d.title}`)) }
  return lines.join('\n')
}

/** an installer: what's open on his projects (to send him); anyone else: their list by a day */
export function SendListModal(p: { who: PersonKey; by?: string; from?: string; level: number }) {
  return isCrew(p.who) ? <SubListModal who={p.who} level={p.level} /> : <TeamListModal {...p} />
}
function TeamListModal({ who, by: by0, from: from0, level }: { who: PersonKey; by?: string; from?: string; level: number }) {
  const s = useStore()
  const me = meOf(s.role)
  const picks = byPicks()
  const [by, setBy] = React.useState(by0 || picks[1].iso)
  const from = from0 || mondayOf(TODAY)
  const items = listFor(s, who, by)
  const done = didOf(s, roleOfPerson(s, who), who, 'all', from).filter((d) => d.day && d.day >= from)
  const name = PEOPLE[who]?.short || 'Them'
  const theirs = who === me
  const byLabel = by === TODAY ? 'Today' : dayShort(by)
  const send = () => {
    s.commit((x) => {
      x.notices.unshift({ id: 'nm' + Date.now().toString(36), text: `${PEOPLE[me]?.short || 'Someone'} sent you a list: ${items.length} to do ${by === TODAY ? 'today' : `by ${byLabel}`}`, when: 'Just now', kind: 'field', unread: true, open: { t: 'sendlist', who, by, from: TODAY }, for: [who], by: me } as any)
    }, `Sent to ${name}`, { sub: `It’s in ${name}’s Inbox, and on the phone when notifications are on. What gets done moves to Done.`, undo: false })
    s.close()
  }
  const copy = async () => {
    try { await navigator.clipboard.writeText(listWords(name, byLabel, items, done)); showPop({ title: 'Copied', sub: 'Paste it in a text or WhatsApp.', tone: 'ok' }) }
    catch { showPop({ title: 'Couldn’t copy it here', tone: 'warn' }) }
  }
  const row = 'flex min-h-[2.75rem] w-full min-w-0 items-center gap-3 border-t border-line-2 px-4 py-2 text-left transition first:border-t-0 hover:bg-wash/60'
  return (
    <Modal level={level} size="md" onClose={s.close}
      title={theirs ? 'Your list' : `A list for ${name}`}
      sub={theirs ? `What’s left ${by === TODAY ? 'for today' : `by ${byLabel}`}, and what you’ve done` : `What ${name} still has to do, and what’s done. Send it: it’s in ${name}’s Inbox, kept up to date`}
      footer={theirs
        ? <Button className="ml-auto" variant="primary" onClick={s.close}>Done</Button>
        : <><Button icon={<Copy />} onClick={() => void copy()} data-sendlist-copy>Copy</Button><Button className="ml-auto" variant="primary" icon={<Send />} onClick={send} data-sendlist-send>Send to {name}</Button></>}>
      <div className="flex flex-col gap-4" data-sendlist={who}>
        {!theirs && (
          <div className="flex flex-wrap items-center gap-2" data-sendlist-by>
            <span className="mr-1 text-[0.9375rem] font-semibold text-ink">By</span>
            {picks.map((p) => (
              <button key={p.key} type="button" onClick={() => setBy(p.iso)} className={cn('inline-flex h-9 items-center rounded-full border px-3.5 text-[0.875rem] font-medium transition', by === p.iso ? 'border-brand-300 bg-brand-50 text-brand-700' : 'border-line bg-pure text-ink-2 hover:bg-wash')} data-sendlist-pick={p.key}>
                {p.label}{p.key !== 'today' && <span className="ml-1.5 text-muted">{md(p.iso)}</span>}
              </button>
            ))}
          </div>
        )}
        <section>
          <div className="flex items-baseline gap-2 pb-1.5 text-[0.9375rem] font-semibold text-ink">Still to do<span className="font-medium text-muted tnum" data-sendlist-left>{items.length}</span></div>
          {items.length ? (
            <div className="overflow-hidden rounded-xl border border-line bg-pure">
              {byJob(items).map((g) => (
                <div key={g.job} className="border-t border-line first:border-t-0" data-sendlist-job={g.job}>
                  <div className="bg-[#f8f8fa] px-4 py-1.5 text-[0.875rem] font-semibold text-ink-2">{g.job}</div>
                  {g.items.map((x) => (
                    <button key={x.key} type="button" onClick={() => s.open(x.open as Parameters<typeof s.open>[0])} className={row} data-sendlist-item={x.key}>
                      <span className="min-w-0 flex-1 break-words text-[0.9375rem] leading-snug text-ink">{x.title}</span>
                      {x.iso && <span className={cn('shrink-0 text-[0.8125rem] tnum', x.late ? 'font-medium text-bad-600' : 'text-muted')}>{dayWords(x)}</span>}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          ) : <div className="flex items-center gap-2 rounded-xl bg-wash px-4 py-3 text-[0.9375rem] text-ok-700" data-sendlist-clear><Check className="h-4 w-4" />Nothing left to do {by === TODAY ? 'today' : `by ${byLabel}`}.</div>}
        </section>
        {done.length > 0 && (
          <section data-sendlist-done>
            <div className="flex items-baseline gap-2 pb-1.5 text-[0.9375rem] font-semibold text-ink">Done{from === TODAY ? ' today' : ` since ${from === mondayOf(TODAY) ? 'Monday' : md(from)}`}<span className="font-medium text-muted tnum">{done.length}</span></div>
            <div className="overflow-hidden rounded-xl border border-line bg-pure">
              {done.map((d) => (
                <button key={d.key} type="button" onClick={() => s.open(d.open as Parameters<typeof s.open>[0])} className={row}>
                  <Check className="h-4 w-4 shrink-0 text-ok-600" strokeWidth={2.6} />
                  <span className="min-w-0 flex-1 break-words text-[0.9375rem] leading-snug"><span className="text-muted line-through decoration-[#b3b3b8]">{d.title}</span>{d.where && d.where !== 'Company' ? <span className="text-faint"> · {d.where}</span> : null}</span>
                  <span className="shrink-0 text-[0.8125rem] text-faint tnum">{d.day === TODAY ? 'Today' : md(d.day)}</span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </Modal>
  )
}

/** (Dec 8) an installer's list: what's still open on each of his projects, and when — to send him on WhatsApp (or
 *  copy it for a text). What he gets, shown first, the way WhatsApp shows it. With it goes one link: his own list on a
 *  page — each one with its photos and videos, and Done to tap as he finishes it (no sign-in for him; the link is the
 *  key). The office sees it right away: the site manager gets it to check */
function SubListModal({ who, level }: { who: PersonKey; level: number }) {
  const s = useStore()
  const jobs = subListOf(s, who)
  const name = PEOPLE[who]?.short || 'him'
  /* the touch-ups' photos and videos on his list */
  const mediaIds = Array.from(new Set(jobs.flatMap((j) => j.lines.flatMap((l) => l.media || []))))
  const media = mediaIds.map((id) => s.files.find((f) => f.id === id)).filter(Boolean) as FileRec[]
  /* his page's link (the real app): asked for once the window opens, with the list as it is now — the button waits for
     it a moment */
  const canLink = jobs.length > 0 && !!REAL.listLink
  const sent = sentListOf(name, jobs)
  const sentKey = JSON.stringify(sent)
  const [link, setLink] = React.useState<string | null | undefined>(canLink ? undefined : null)
  React.useEffect(() => {
    if (!canLink) { setLink(null); return }
    let live = true
    const give = setTimeout(() => { if (live) setLink((x) => (x === undefined ? null : x)) }, 8000)
    void REAL.listLink!(who, JSON.parse(sentKey) as SentList).then((u) => { if (live) setLink(u) }).catch(() => { if (live) setLink(null) })
    return () => { live = false; clearTimeout(give) }
  }, [who, canLink, sentKey])
  const words = subWords(PEOPLE[who]?.short || '', jobs, link || undefined)
  const phone = (crewInfo[who]?.phone || s.team.find((m) => m.key === who)?.phone || '').replace(/[^\d]/g, '')
  const wa = `https://wa.me/${phone ? (phone.length === 10 ? '1' + phone : phone) : ''}?text=${encodeURIComponent(words)}`
  const copy = async () => {
    try { await navigator.clipboard.writeText(words); showPop({ title: 'Copied', sub: 'Paste it in a text or WhatsApp.', tone: 'ok' }) }
    catch { showPop({ title: 'Couldn’t copy it here', tone: 'warn' }) }
  }
  const n = jobs.reduce((k, j) => k + j.lines.length, 0)
  const photos = media.filter((f) => !isVideoFile(f)).length
  const videos = media.length - photos
  const mediaWords = [photos ? `${photos} ${photos === 1 ? 'photo' : 'photos'}` : '', videos ? `${videos} ${videos === 1 ? 'video' : 'videos'}` : ''].filter(Boolean).join(' and ')
  const waiting = link === undefined
  return (
    <Modal level={level} size="md" onClose={s.close} title={`What’s open for ${name}`} sub={n ? `${n} on ${jobs.length} ${jobs.length === 1 ? 'job' : 'jobs'} · what ${name} gets on WhatsApp` : `Nothing open on ${name}’s jobs`}
      footer={<>
        <Button icon={<Copy />} onClick={() => void copy()} disabled={waiting} data-sendlist-copy>Copy</Button>
        {waiting
          ? <Button className="ml-auto" variant="primary" disabled data-sendlist-waiting>Getting his list’s link…</Button>
          : <a href={wa} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex h-10 items-center gap-2 rounded-[0.625rem] bg-brand-600 px-4 text-[0.9375rem] font-semibold text-white transition hover:bg-brand-700" data-sendlist-whatsapp><Send className="h-4 w-4" />Send on WhatsApp</a>}
      </>}>
      <div className="flex flex-col gap-4" data-sendlist={who} data-sendlist-sub>
        {jobs.length > 0 && (
          /* what he gets: the message, the way WhatsApp shows it */
          <section className="rounded-[1rem] bg-[#eaeaee] p-3 sm:p-4" data-sendlist-preview>
            <div className="ml-auto max-w-[34rem] rounded-[0.75rem] rounded-tr-[0.25rem] bg-[#d9fdd3] p-1.5 shadow-[0_1px_1px_rgba(0,0,0,.08)]">
              {/* the link's card, on top of the message (WhatsApp makes it from the page) */}
              {link && (
                <div className="mb-1 flex items-center gap-2.5 overflow-hidden rounded-[0.5rem] bg-[#cfe9c7] p-1.5" data-sendlist-card>
                  {media.find((f) => f.thumb) ? <img src={media.find((f) => f.thumb)!.thumb} alt="" className="h-12 w-12 shrink-0 rounded-[0.375rem] object-cover" /> : <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-[0.375rem] bg-white/60 text-[#4b6b45]"><Link2 className="h-5 w-5" /></span>}
                  <span className="min-w-0">
                    <span className="block text-[0.875rem] font-semibold leading-tight text-[#1f2c1d]">{name}’s list · Cobblestone</span>
                    <span className="block text-[0.8125rem] leading-snug text-[#4b5a48]">{n} to do on {jobs.length} {jobs.length === 1 ? 'job' : 'jobs'}{mediaWords ? ` · ${mediaWords}` : ''}</span>
                  </span>
                </div>
              )}
              <div className="whitespace-pre-wrap break-words px-1.5 pb-1 pt-0.5 text-[0.9375rem] leading-[1.4] text-[#111b21]" data-sendlist-words>
                {words.split('\n').map((ln, i) => {
                  /* *bold*, a link — as WhatsApp shows them */
                  const parts = ln.split(/(\*[^*]+\*|https?:\/\/\S+)/g)
                  return <React.Fragment key={i}>{parts.map((x, k) => /^\*[^*]+\*$/.test(x) ? <strong key={k} className="font-semibold">{x.slice(1, -1)}</strong> : /^https?:/.test(x) ? <span key={k} className="break-all text-[#027eb5] underline" data-sendlist-link>{x}</span> : x)}{'\n'}</React.Fragment>
                })}
                {waiting && <span className="text-[#667781]" data-sendlist-getting>Getting the link to his list…</span>}
              </div>
            </div>
          </section>
        )}
        {/* the photos and videos the link shows: tap one to see it */}
        {media.length > 0 && (
          <section data-sendlist-media>
            <div className="pb-1.5 text-[0.875rem] text-muted">{link === null && !REAL.listLink ? `In the real app, a link to his list goes with it: each one with its own ${mediaWords}, and Done to tap when it’s finished.` : `His list shows each one with its own ${photos ? 'photos' : ''}${photos && videos ? ' and ' : ''}${videos ? 'videos' : ''}:`}</div>
            <div className="flex flex-wrap gap-1.5">
              {media.map((f) => (
                <button key={f.id} type="button" onClick={() => void showFile(f, media)} aria-label={`Open ${f.name}`} className="relative h-14 w-14 overflow-hidden rounded-lg border border-line-2 bg-wash-2" data-sendlist-thumb={f.id}>
                  {f.thumb ? <img src={f.thumb} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full w-full items-center justify-center bg-ink text-white"><Play className="h-4 w-4" /></span>}
                  {isVideoFile(f) && f.thumb && <span className="absolute inset-0 flex items-center justify-center bg-black/25 text-white"><Play className="h-4 w-4" /></span>}
                </button>
              ))}
            </div>
          </section>
        )}
        {!jobs.length && <div className="flex items-center gap-2 rounded-xl bg-wash px-4 py-3 text-[0.9375rem] text-ok-700"><Check className="h-4 w-4" />Nothing open on {name}’s projects.</div>}
        {/* (Dec 10, Jacob: "I want to see what it's going to look like on his end") his page, as he sees it */}
        {jobs.length > 0 && (
          <button type="button" onClick={() => s.open({ t: 'subpage', who, link: link || undefined })} className="flex min-h-[2.75rem] w-full items-center gap-2.5 rounded-xl border border-line bg-pure px-4 text-left text-[0.9375rem] font-medium text-ink transition hover:bg-wash" data-sendlist-page>
            <Smartphone className="h-4 w-4 shrink-0 text-muted" />See the page {name} gets<span className="ml-auto text-[0.8125rem] font-normal text-muted">when he taps the link</span>
          </button>
        )}
        {/* (Dec 8) more for him: touch-ups from other projects (a few houses' repairs) */}
        {['owner', 'pm', 'office', 'site'].includes(s.role) && (
          <button type="button" onClick={() => s.open({ t: 'handtouch', who, back: true })} className="flex min-h-[2.75rem] w-full items-center gap-2.5 rounded-xl border border-dashed border-[#ccccd0] px-4 text-left text-[0.9375rem] font-medium text-brand-700 transition hover:bg-brand-50/50" data-sendlist-give>
            <Plus className="h-4 w-4 shrink-0" />Give {name} touch-ups from other projects
          </button>
        )}
      </div>
    </Modal>
  )
}

/** (Dec 10, Jacob: "I want to see what it's going to look like on his end … what can he do? I want to experiment") the
 *  page his link opens, as he sees it on his phone — the same page, drawn the same way: each job, what's still open on
 *  it, each touch-up's photos and videos, and Done on each. Nothing here can be tapped (it's how it looks); in the real
 *  app, Open his page opens the real one — a Done there counts as his (he can take it back there too). No sign-in for
 *  him: the link is the key, and it shows only his list */
export function SubPageModal({ who, link, level }: { who: PersonKey; link?: string; level: number }) {
  const s = useStore()
  const jobs = subListOf(s, who)
  const name = PEOPLE[who]?.short || 'Him'
  /* the photos and videos at full size where they're kept (else their small picture) */
  const ids = Array.from(new Set(jobs.flatMap((j) => j.lines.flatMap((l) => l.media || []))))
  const files = ids.map((id) => s.files.find((f) => f.id === id)).filter(Boolean) as FileRec[]
  const [urls, setUrls] = React.useState<Record<string, string>>({})
  React.useEffect(() => {
    let live = true
    void Promise.all(files.map(async (f) => [f.id, (await fileUrl(f).catch(() => undefined)) || ''] as const)).then((xs) => { if (live) setUrls(Object.fromEntries(xs.filter(([, u]) => !!u))) })
    return () => { live = false }
  }, [ids.join(',')]) // eslint-disable-line react-hooks/exhaustive-deps
  const mediaOf = (list?: string[]): ListMedia[] => (list || []).map((id) => files.find((f) => f.id === id)).filter(Boolean).map((f) => {
    const url = urls[f!.id]
    /* a video with only its small picture yet: shown as that picture */
    return url ? { kind: isVideoFile(f!) ? 'video' as const : 'photo' as const, url } : { kind: 'photo' as const, url: f!.thumb || '' }
  }).filter((m) => !!m.url)
  const page: ListJob[] = jobs.map((j) => ({ name: j.name, address: j.address, finish: j.finish, items: j.lines.map((l) => ({ kind: l.kind, id: l.kind === 'touch' ? l.punch : undefined, text: l.what, where: l.where, when: whenWords(l) || undefined, late: l.late || undefined, media: mediaOf(l.media) })) }))
  const html = renderList({ name, jobs: page, day: md(TODAY) })
  return (
    <Modal level={level} size="md" onClose={s.close} title={`The page ${name} gets`} sub={`What he sees when he taps the link. No sign-in. Each Done he taps comes in right away`}
      footer={<>
        {link && <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-[0.625rem] border border-[#d4d4d8] bg-white px-4 text-[0.9375rem] font-semibold text-ink-2 shadow-xs transition hover:bg-wash" title="A Done tapped there counts as his. He can take it back there" data-subpage-open><ExternalLink className="h-4 w-4" />Open his page</a>}
        <Button className="ml-auto" variant="primary" onClick={s.close}>Done</Button>
      </>}>
      <div className="flex justify-center" data-subpage={who}>
        {/* a phone's screen: the page itself, nothing on it taps (it's how it looks) */}
        <div className="w-full max-w-[24.375rem] overflow-hidden rounded-[2rem] border-[0.5rem] border-[#1f1e1b] bg-[#f1f1f3] shadow-[0_18px_40px_-24px_rgba(0,0,0,.45)]">
          <iframe title={`${name}’s page`} srcDoc={html} sandbox="allow-same-origin" className="block h-[min(42rem,64vh)] w-full border-0" data-subpage-frame />
        </div>
      </div>
    </Modal>
  )
}
