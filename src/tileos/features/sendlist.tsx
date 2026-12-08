/* (Dec 8) A list to send. For an installer (a sub — the installer's own window): what's still open on each of his
 * projects — the rooms not finished, the touch-ups, what's his to do — and when each is due (his project's finish), in
 * words for WhatsApp; he's asked to say when each will be done. For someone on the team: what they still have to do by
 * a day, and what they've done since — in their Inbox, kept up to date. Copy: the same list in words */
import * as React from 'react'
import { Check, Copy, Plus, Send } from 'lucide-react'
import { useStore, meOf, type Store } from '@/tileos/store'
import { Modal } from '@/tileos/components/ui/overlay'
import { Button } from '@/tileos/components/ui/core'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import { TODAY, addDays, dow, md, dayShort, daysBetween, isoFromLabel } from '@/tileos/lib/today'
import { cn } from '@/tileos/lib/utils'
import { showPop } from '@/tileos/lib/pop'
import { plateOf, didOf, cleanTitle, roleOfPerson, type PlateItem } from './mytasks'
import { todoOf } from './stepwin'
import { CREWS, crewInfo } from '@/tileos/data/model'
import { roomPct, surfacePct } from '@/tileos/data/jobs'
import { installerOf } from './upcoming'
import { punchDue } from './touchups'
import { takesTile } from './steps'

/* ================= an installer's list: what's still open on his projects, and when ================= */
export type SubLine = { key: string; what: string; when?: string; late?: boolean; open: { t: string; [k: string]: unknown } }
export type SubJob = { jobId: string; name: string; finish?: string; lines: SubLine[] }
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
        lines.push({ key: `r:${r.name}`, what: `${r.name}: ${left.map((x) => x.name.toLowerCase()).join(', ')}${pct > 0 ? ` (${pct}% done)` : ''}`, open: { t: 'room', jobId: j.id, room: r.name } })
      })
    }
    /* the touch-ups that are his (or nobody's yet, on his project) */
    s.punch.filter((p) => p.jobId === j.id && toFix(p) && (p.owner === who || (!p.owner && (installerOf(s, j) === who || j.crew === who)))).forEach((p) => {
      const d = punchDue(p)
      lines.push({ key: `p:${p.id}`, what: `Touch-up: ${p.text}${p.where ? ` (${p.where})` : ''}`, when: d?.text, late: d?.late, open: p.taskId ? { t: 'task', id: p.taskId } : { t: 'job', id: j.id } })
    })
    /* what's his to do there */
    s.tasks.filter((t) => t.jobId === j.id && t.owner === who && t.state === 'now').forEach((t) => {
      const iso = isoFromLabel(t.due)
      lines.push({ key: `t:${t.id}`, what: cleanTitle(t.short || t.title, j), when: iso ? (iso === TODAY ? 'Today' : dayShort(iso)) : undefined, late: !!iso && iso < TODAY, open: { t: 'task', id: t.id } })
    })
    const fin = isoFromLabel(j.dates?.finish)
    return { jobId: j.id, name: j.name, finish: fin ? md(fin) : undefined, lines }
  }).filter((x) => x.lines.length)
}
/** his list in words, for WhatsApp: each project, when it's to be finished, what's still open — and when will it be done */
export function subWords(name: string, jobs: SubJob[]): string {
  const out = [`Hi ${name}, here’s what’s still open on your jobs:`]
  jobs.forEach((j) => {
    out.push('', `${j.name}${j.finish ? ` · to finish by ${j.finish}` : ''}`)
    j.lines.forEach((l) => out.push(`• ${l.what}${l.when ? ` · ${l.late ? `was due ${l.when.replace(/^Was due /, '')}` : `due ${l.when}`}` : ''}`))
  })
  if (!jobs.length) out.push('', 'Nothing open right now. Thank you!')
  else out.push('', 'When will each be done? Please let me know.')
  return out.join('\n')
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
                  <div className="bg-[#faf8f4] px-4 py-1.5 text-[0.875rem] font-semibold text-ink-2">{g.job}</div>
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
                  <span className="min-w-0 flex-1 break-words text-[0.9375rem] leading-snug"><span className="text-muted line-through decoration-[#b9b3a8]">{d.title}</span>{d.where && d.where !== 'Company' ? <span className="text-faint"> · {d.where}</span> : null}</span>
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
 *  copy it for a text). Each line opens where it is */
function SubListModal({ who, level }: { who: PersonKey; level: number }) {
  const s = useStore()
  const jobs = subListOf(s, who)
  const name = PEOPLE[who]?.short || 'him'
  const words = subWords(PEOPLE[who]?.short || '', jobs)
  const phone = (crewInfo[who]?.phone || s.team.find((m) => m.key === who)?.phone || '').replace(/[^\d]/g, '')
  const wa = `https://wa.me/${phone ? (phone.length === 10 ? '1' + phone : phone) : ''}?text=${encodeURIComponent(words)}`
  const copy = async () => {
    try { await navigator.clipboard.writeText(words); showPop({ title: 'Copied', sub: 'Paste it in a text or WhatsApp.', tone: 'ok' }) }
    catch { showPop({ title: 'Couldn’t copy it here', tone: 'warn' }) }
  }
  const n = jobs.reduce((k, j) => k + j.lines.length, 0)
  const row = 'flex min-h-[2.75rem] w-full min-w-0 items-center gap-3 border-t border-line-2 px-4 py-2 text-left transition first:border-t-0 hover:bg-wash/60'
  return (
    <Modal level={level} size="md" onClose={s.close} title={`What’s open for ${name}`} sub={n ? `${n} on ${jobs.length} ${jobs.length === 1 ? 'project' : 'projects'}. Send it to ${name}: he says when each will be done` : `Nothing open on ${name}’s projects`}
      footer={<><Button icon={<Copy />} onClick={() => void copy()} data-sendlist-copy>Copy</Button><a href={wa} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex h-10 items-center gap-2 rounded-[0.625rem] bg-brand-600 px-4 text-[0.9375rem] font-semibold text-white transition hover:bg-brand-700" data-sendlist-whatsapp><Send className="h-4 w-4" />Send on WhatsApp</a></>}>
      <div className="flex flex-col gap-4" data-sendlist={who} data-sendlist-sub>
        {jobs.map((j) => (
          <section key={j.jobId} data-sendlist-job={j.name}>
            <div className="flex items-baseline gap-2 pb-1.5"><span className="text-[0.9375rem] font-semibold text-ink">{j.name}</span>{j.finish && <span className="text-[0.875rem] text-muted">to finish by {j.finish}</span>}</div>
            <div className="overflow-hidden rounded-xl border border-line bg-pure">
              {j.lines.map((l) => (
                <button key={l.key} type="button" onClick={() => s.open(l.open as Parameters<typeof s.open>[0])} className={row} data-sendlist-item={l.key}>
                  <span className="min-w-0 flex-1 break-words text-[0.9375rem] leading-snug text-ink">{l.what}</span>
                  {l.when && <span className={cn('shrink-0 text-[0.8125rem] tnum', l.late ? 'font-medium text-bad-600' : 'text-muted')}>{l.when}</span>}
                </button>
              ))}
            </div>
          </section>
        ))}
        {!jobs.length && <div className="flex items-center gap-2 rounded-xl bg-wash px-4 py-3 text-[0.9375rem] text-ok-700"><Check className="h-4 w-4" />Nothing open on {name}’s projects.</div>}
        {/* (Dec 8) more for him: touch-ups from other projects (a few houses' repairs) */}
        {['owner', 'pm', 'office', 'site'].includes(s.role) && (
          <button type="button" onClick={() => s.open({ t: 'handtouch', who, back: true })} className="flex min-h-[2.75rem] w-full items-center gap-2.5 rounded-xl border border-dashed border-[#d2cbc0] px-4 text-left text-[0.9375rem] font-medium text-brand-700 transition hover:bg-brand-50/50" data-sendlist-give>
            <Plus className="h-4 w-4 shrink-0" />Give {name} touch-ups from other projects
          </button>
        )}
      </div>
    </Modal>
  )
}
