/* (Dec 31, 12:20, Jacob: "we need a report which we can see all the stuff, outstanding jobs, with all the comments in it. Right now I have
 * things on my Today, he has things on his Today… you shouldn't have to click in, you should be able to run through it, like a very nice
 * report, each job with all the outstanding stuff") One page to read from top to bottom, with him, on a screen or on paper: every open
 * job, where it's up to, and under it everything that isn't done, whoever has it: problems first, then by day. Each says whose it is and
 * when, and what people wrote on it right there. Its touch-ups are listed one by one. What isn't about a job is at the end. Any line opens
 * the thing itself. The office and the site manager the same */
import * as React from 'react'
import { HardHat, Printer, UserRound } from 'lucide-react'
import { useStore, meOf, type Store } from '@/tileos/store'
import { Button, Faces } from '@/tileos/components/ui/core'
import { BAND, Filter, GROUP_STICKY, Page } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, PRICING_STAGES, type Job, type PersonKey } from '@/tileos/data/model'
import type { Task } from '@/tileos/data/work'
import { timeLabel } from '@/tileos/data/calendar'
import { TODAY, addDays, dayLongFull, dayShort, isoFromLabel, labelFromIso, md } from '@/tileos/lib/today'
import { printNode } from '@/tileos/lib/print'
import { todoRows } from './job/whatsleft'
import { isNote, saysMore, waitTitle } from './mytasks'
import { STATUS_WORD, statusOf, type StatusKey } from './status'
import { touchNext } from './touchnext'
import { installerOf } from './upcoming'
import { UrgentTag } from './todayparts'
import { whenOf } from './projectlist'
import { withoutQuote } from './camefrom'

export type OpenNote = { who?: string; day?: string; text: string }
export type OpenItem = { key: string; text: string; where?: string; who?: PersonKey; fixed?: boolean; note?: string }
export type OpenLine = {
  key: string; what: string; tag?: 'Problem' | 'Urgent'
  /** everyone on it */ who: PersonKey[]
  when?: string; iso?: string; late?: boolean
  notes: OpenNote[]
  /** its touch-ups, one by one, and what's next with them */ items?: OpenItem[]; step?: string
  open: () => void
}
export type OpenJob = { key: string; job?: Job; name: string; at: StatusKey | 'pricing' | 'none'; facts: string[]; lines: OpenLine[] }

const cap = (t: string) => t.trim().replace(/^./, (c) => c.toUpperCase())
const dayOf = (label?: string) => { const iso = label ? isoFromLabel(label) : undefined; return iso === TODAY ? 'Today' : iso ? md(iso) : label && !/^just now$/i.test(label) ? label : 'Today' }
/** what was written with a to-do, and what anyone wrote on it since, oldest first. (Jan 1, 11:40, Jacob: "it came in the whole wording from the
 *  WhatsApp, the transcript. Shouldn't be that way. It should be very simple, clean") not the message it was made from: its words are the to-do's,
 *  and the message is a tap away in its window */
function notesOf(t: Task): OpenNote[] {
  const said = withoutQuote((t.detail || '').trim())
  return [
    ...(t.state === 'waiting' && t.waitingOn ? [{ text: `Waiting on ${t.waitingOn}` }] : []),
    ...(said && saysMore(said, t.title) ? [{ text: said }] : []),
    ...(t.log || []).filter(isNote).map((l) => ({ who: l.who, day: dayOf(l.date), text: withoutQuote(l.text) })),
    ...(t.said ? [{ who: 'The GC', text: t.said.text }] : []),
  ].filter((n) => n.text)
}
const people = (t: Task) => Array.from(new Set([t.owner, ...(t.also || [])])).filter((p): p is PersonKey => !!p && !!PEOPLE[p])
/** money and prices are the office's: the site manager sees his own */
const theirs = (s: Store, t?: Task) => s.role !== 'site' || !t || !['Money', 'Pricing'].includes(t.type) || people(t).includes(meOf(s.role))
const byDay = (a: OpenLine, b: OpenLine) => Number(b.tag === 'Problem') - Number(a.tag === 'Problem') || Number(b.tag === 'Urgent') - Number(a.tag === 'Urgent') || (a.iso || '9999').localeCompare(b.iso || '9999')

function taskLine(s: Store, t: Task): OpenLine {
  const waiting = t.state === 'waiting', day = waiting ? t.followUp || t.due : t.state === 'later' ? t.laterUntil : t.due, iso = day ? isoFromLabel(day) : undefined, late = !waiting && t.state === 'now' && !!iso && iso < TODAY
  return { key: t.id, what: cap(waitTitle(t) || t.title), tag: t.tone === 'bad' ? 'Problem' : t.urgent ? 'Urgent' : undefined, who: people(t), iso, late, when: [iso ? (late ? `Was due ${md(iso)}` : waiting && iso > TODAY ? `Follow up ${md(iso)}` : waiting ? 'Follow up now' : labelFromIso(iso)) : '', t.at || ''].filter(Boolean).join(', ') || undefined, notes: notesOf(t), open: () => s.open({ t: 'task', id: t.id }) }
}
/** everything open on one job, a line each */
export function linesOf(s: Store, job: Job): OpenLine[] {
  const out: OpenLine[] = [], task = (id: string) => s.tasks.find((t) => t.id === id)
  if (PRICING_STAGES.includes(job.stage)) return s.tasks.filter((t) => t.jobId === job.id && t.state !== 'done' && !t.repeat && theirs(s, t)).map((t) => taskLine(s, t)).sort(byDay)
  todoRows(s, job).rows.forEach((r) => {
    const t = task(r.key)
    if (t) { if (theirs(s, t)) out.push(taskLine(s, t)); return }
    if (r.key === 'touchups') {
      const tn = touchNext(s, job), all = tn?.open || []
      out.push({
        key: r.key, what: 'Touch-ups', step: tn?.step === 'who' ? 'Pick who does them' : tn?.step === 'book' ? 'Book the return visit' : tn?.step === 'check' ? 'Check them' : undefined, who: r.who ? [r.who] : [], iso: r.iso, late: r.late, when: r.when,
        notes: (tn?.tasks || []).flatMap(notesOf), open: r.open,
        items: all.map((p) => ({ key: p.id, text: cap(p.text.replace(/\.$/, '')), where: p.where && p.where !== 'To place' ? p.where.split(' · ')[0] : undefined, who: p.owner, fixed: p.status === 'verify', note: withoutQuote(p.note) || undefined })),
      })
      return
    }
    const step = /^s:(.+)$/.exec(r.key)?.[1], rec = step ? s.stepRecs[job.id]?.[step] : undefined
    out.push({ key: r.key, what: cap(r.what), tag: r.tone === 'bad' ? 'Problem' : undefined, who: r.who && PEOPLE[r.who] ? [r.who] : [], iso: r.iso, late: r.late, when: r.iso ? r.when : undefined, notes: (rec?.notes || []).map((l) => ({ who: l.who, day: dayOf(l.date), text: l.text })), open: r.open })
  })
  /* a meeting there that's coming */
  s.events.filter((e) => !e.done && e.jobId === job.id && e.date >= TODAY && e.date <= addDays(TODAY, 21)).forEach((e) => out.push({ key: 'e' + e.id, what: cap(e.title), who: e.people.filter((p) => !!PEOPLE[p]), iso: e.date, when: `${e.date === TODAY ? 'Today' : dayShort(e.date)}, ${timeLabel(e.start)}`, notes: [], open: () => s.open({ t: 'event', id: e.id }) }))
  return out.sort(byDay)
}

const ORDER: OpenJob['at'][] = ['progress', 'touchups', 'hold', 'coming', 'done', 'pricing', 'none']
/** every job with something open, in the order it's gone through: in progress, touch-ups, on hold, getting ready, and a finished one that
 *  still has something. Then the estimates with something to do, and what isn't about a job */
export function openJobs(s: Store): { list: OpenJob[]; /** open jobs with nothing left on them */ clear: Job[] } {
  const me = meOf(s.role), site = s.role === 'site', list: OpenJob[] = [], clear: Job[] = []
  Object.values(s.jobs).filter((j) => !j.lostReason).forEach((j) => {
    const pricing = PRICING_STAGES.includes(j.stage), at: OpenJob['at'] = pricing ? 'pricing' : statusOf(j)
    let lines = linesOf(s, j)
    /* estimates are the office's: he sees what's his on them */
    if (pricing && site) lines = lines.filter((l) => l.who.includes(me))
    if (!lines.length) { if (!pricing && at !== 'done') clear.push(j); return }
    const crew = installerOf(s, j) || (j.crew as PersonKey | undefined), hold = j.hold?.reason && !/^on hold$/i.test(j.hold.reason) ? j.hold.reason : ''
    list.push({ key: j.id, job: j, name: j.name, at, facts: pricing ? ['Estimate'] : [STATUS_WORD[at as StatusKey], hold, at === 'progress' ? `${Math.round(j.pct ?? 0)}%` : '', crew && PEOPLE[crew] ? PEOPLE[crew].short : '', whenOf(s, j).text].filter(Boolean) as string[], lines })
  })
  const num = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
  list.sort((a, b) => ORDER.indexOf(a.at) - ORDER.indexOf(b.at) || num.compare(a.name, b.name))
  /* not about a job: everyone's for the admin, else your own. A lead's follow-up is on Leads */
  const rest = s.tasks.filter((t) => (!t.jobId || !s.jobs[t.jobId]) && !t.lead && t.state !== 'done' && !t.repeat && (['owner', 'pm'].includes(s.role) || people(t).includes(me))).map((t) => taskLine(s, t)).sort(byDay)
  if (rest.length) list.push({ key: 'none', name: 'Not about a job', at: 'none', facts: [], lines: rest })
  return { list, clear: clear.sort((a, b) => num.compare(a.name, b.name)) }
}
/** each touch-up is one, the same as each to-do */
const countOf = (lines: OpenLine[]) => lines.reduce((n, l) => n + (l.items?.length || 1), 0)
/** on Reports: how many jobs have something open */
export const openNow = (s: Store) => { const n = openJobs(s).list.filter((x) => x.job).length; return n ? `${n} ${n === 1 ? 'job' : 'jobs'}` : 'Nothing open' }

/* (Jan 1, 11:40, Jacob: "I see certain things have like black dots, white dots. It's not so clean… It should be very simple, clean. In order you should
   be able to review this") every open thing is one line, a touch-up and a to-do the same: what, whose (their circles), when. What people wrote is
   under it, small. A computer: three columns. Paper: the names, a circle says nothing there. A phone: when is under the words */
const ROW = 'grid w-full grid-cols-[minmax(0,1fr)_auto] gap-x-5 border-t border-line-2 px-5 py-2.5 text-left break-inside-avoid md:grid-cols-[minmax(0,1fr)_3.25rem_8rem] print:grid-cols-[minmax(0,1fr)_7rem_7.5rem] print:px-2 print:py-1.5 max-md:gap-x-3 max-md:px-4'
const short = (k?: string) => (k ? PEOPLE[k as PersonKey]?.short || k : '')
const names = (l: PersonKey[]) => l.map((p) => short(p)).join(' and ')
/** what someone wrote: the words, then who and when, smaller */
const Note = ({ n }: { n: OpenNote }) => <div className="min-w-0 whitespace-pre-line break-words text-[0.875rem] leading-[1.375rem] text-muted" data-open-note>{n.text}{n.who && <span className="whitespace-nowrap text-[0.8125rem] text-faint" data-open-by>{'\u2002'}{short(n.who)}{n.day ? `, ${n.day}` : ''}</span>}</div>
type One = { key: string; what: string; where?: string; tag?: OpenLine['tag']; who: PersonKey[]; when?: string; tone?: 'bad' | 'ok'; notes: OpenNote[]; open: () => void; marks: Record<`data-${string}`, string> }
function Line({ l, one }: { l: One; /** only this person is shown: no need to say it */ one?: PersonKey }) {
  const who = one ? l.who.filter((k) => k !== one) : l.who
  const when = l.when && <span className={cn('whitespace-nowrap text-[0.875rem] leading-6 tnum', l.tone === 'bad' ? 'font-medium text-bad-600' : l.tone === 'ok' ? 'font-medium text-ok-700' : 'text-muted')} data-open-when>{l.when}</span>
  return (
    <div role="button" tabIndex={0} onClick={l.open} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) l.open() }} className={cn(ROW, 'row-hover cursor-pointer outline-none focus-visible:bg-wash')} {...l.marks}>
      <div className="min-w-0">
        <div className="flex min-w-0 items-baseline gap-x-2 text-[0.9375rem] leading-6 text-ink">
          {l.tag === 'Urgent' && <UrgentTag />}{l.tag === 'Problem' && <span className="shrink-0 text-[0.8125rem] font-semibold text-bad-700" data-open-problem>Problem</span>}
          <span className="min-w-0 break-words" data-open-what>{l.what}{l.where && <span className="text-muted" data-open-where>, {l.where}</span>}</span>
        </div>
        <div className="empty:hidden md:hidden print:hidden">{when}</div>
        {l.notes.map((n, i) => <Note key={i} n={n} />)}
      </div>
      <span className="flex min-w-0 items-start" data-open-who><Faces who={who} className="print:hidden" /><span className="hidden min-w-0 break-words text-[0.875rem] leading-6 text-ink-2 print:block">{names(who)}</span></span>
      <span className="min-w-0 text-right max-md:hidden max-md:print:block">{when}</span>
    </div>
  )
}
/** a job's touch-ups, or the rest of it, when it has both: the same two as in the job itself. What's next with the touch-ups is at its end */
const Part = ({ title, n, right }: { title: string; n: number; right?: React.ReactNode }) => (
  <div className="flex min-h-9 items-end justify-between gap-3 border-t border-line-2 px-5 pb-1 pt-2 text-[0.8125rem] leading-5 break-after-avoid max-md:px-4 print:min-h-0 print:px-2" data-open-part={title}><span className="font-semibold text-forest-700">{title}<span className="ml-1.5 font-normal tnum text-muted">{n}</span></span>{right}</div>
)
/** everything open on one job: its touch-ups first when that's where it's up to, the same as in the job */
function Lines({ j, one }: { j: OpenJob; one?: PersonKey }) {
  const touch = j.lines.find((l) => l.items), rest = j.lines.filter((l) => l !== touch)
  const A: One[] = (touch?.items || []).map((i) => ({ key: i.key, what: i.text, where: i.where && !i.text.toLowerCase().includes(i.where.toLowerCase()) ? i.where.charAt(0).toLowerCase() + i.where.slice(1) : undefined, who: i.who ? [i.who] : [], when: i.fixed ? 'To check' : touch?.step === 'book' || touch?.step === 'who' ? undefined : touch?.when, tone: i.fixed ? 'ok' : touch?.late ? 'bad' : undefined, notes: i.note ? [{ text: i.note }] : [], open: touch!.open, marks: { 'data-open-item': i.key } }))
  const B: One[] = rest.map((l) => ({ key: l.key, what: l.what, tag: l.tag, who: l.who, when: l.when, tone: l.late ? 'bad' : undefined, notes: l.notes, open: l.open, marks: { 'data-open-line': l.key } }))
  const line = (l: One) => <Line key={l.key} l={l} one={one} />
  const touches = touch && (
    <div key="touch" data-open-line={touch.key}>
      <Part title="Touch-ups" n={A.length} right={touch.step && <button type="button" onClick={touch.open} className="flex shrink-0 items-center gap-2 rounded font-semibold text-brand-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand-300 print:text-ink" data-open-step>{touch.who.length > 0 && !one && <Faces who={touch.who} size={20} className="print:hidden" />}{touch.step}</button>} />
      {A.map(line)}
      {touch.notes.length > 0 && <div className="border-t border-line-2 px-5 py-2.5 max-md:px-4 print:px-2">{touch.notes.map((n, i) => <Note key={i} n={n} />)}</div>}
    </div>
  )
  const todos = B.length > 0 && <div key="todo">{touch && <Part title="To do" n={B.length} />}{B.map(line)}</div>
  return <>{j.at === 'touchups' ? [touches, todos] : [todos, touches]}</>
}

export function OpenReportPage() {
  const s = useStore(), me = meOf(s.role)
  const [at, setAt] = React.useState<StatusKey | 'all'>('all'), [who, setWho] = React.useState<string>('all')
  const paper = React.useRef<HTMLDivElement>(null)
  const { list: all, clear } = React.useMemo(() => openJobs(s), [s.jobs, s.tasks, s.punch, s.stepRecs, s.events, s.bookings, s.prep, s.rooms, s.role, s.team]) // eslint-disable-line react-hooks/exhaustive-deps
  /* whose: you first, then whoever has something open, by name. A touch-up is whoever's fixing it */
  const has = (l: OpenLine) => new Set<string>([...l.who, ...(l.items || []).map((i) => i.who || '')].filter(Boolean))
  const inside = new Set(s.team.filter((m) => m.status !== 'off' && !['crew', 'client'].includes(m.role)).map((m) => m.key as string))
  const everyone = Array.from(new Set(all.flatMap((j) => j.lines.flatMap((l) => [...has(l)])))).sort((a, b) => Number(b === me) - Number(a === me) || Number(inside.has(b)) - Number(inside.has(a)) || short(a).localeCompare(short(b)))
  const list = all.filter((j) => at === 'all' || j.at === at).map((j) => ({ ...j, lines: who === 'all' ? j.lines : j.lines.filter((l) => has(l).has(who)) })).filter((j) => j.lines.length)
  const jobs = list.filter((j) => j.job).length, n = list.reduce((k, j) => k + countOf(j.lines), 0), late = list.reduce((k, j) => k + j.lines.filter((l) => l.late).length, 0)
  const counts = (k: StatusKey) => all.filter((j) => j.at === k).length
  const title = 'Outstanding by job'
  return (
    <Page
      title={title}
      phoneTitle
      sub={n ? <><span data-open-sum>{`${n} ${n === 1 ? 'thing' : 'things'} open on ${jobs} ${jobs === 1 ? 'job' : 'jobs'}`}</span>{late > 0 && <span className="font-medium text-bad-600"> · {late} late</span>}</> : undefined}
      actions={<Button className="max-md:hidden" icon={<Printer />} disabled={!n} onClick={() => printNode(paper.current, `${title}, ${md(TODAY)}`)} data-open-print>Print</Button>}
      toolbar={
        <>
          <Filter<StatusKey> label="Status" allLabel="All open" value={at} icon={<HardHat />} onChange={(v) => setAt(v)} options={(['progress', 'touchups', 'hold', 'coming'] as const).filter((k) => counts(k)).map((k) => ({ key: k, label: STATUS_WORD[k], hint: `${counts(k)} ${counts(k) === 1 ? 'job' : 'jobs'}` }))} />
          <Filter<string> label="Whose" allLabel="Everyone" value={who} icon={<UserRound />} onChange={(v) => setWho(v)} options={everyone.map((k) => ({ key: k, label: k === me ? 'Mine' : PEOPLE[k as PersonKey]?.name || k }))} />
        </>
      }
    >
      <div ref={paper} className="[print-color-adjust:exact] [-webkit-print-color-adjust:exact]" data-open-report={jobs}>
        <div className="hidden pb-2 print:block"><div className="font-display text-[1.5rem] font-bold leading-8 text-ink">{title}</div><div className="text-[0.875rem] leading-6 text-muted">Cobblestone Tile Installation, {dayLongFull(TODAY)}. {n} {n === 1 ? 'thing' : 'things'} open on {jobs} {jobs === 1 ? 'job' : 'jobs'}</div></div>
        {list.map((j) => (
          <section key={j.key} className="[&+section]:border-t [&+section]:border-line print:pt-3 print:[&+section]:border-t-0" data-open-job={j.key}>
            <div className={cn(BAND, GROUP_STICKY, 'min-h-[3.25rem] !items-baseline gap-x-4 !border-t-0 !bg-[#e6efe9] px-5 py-3 [--colhead:0px] break-after-avoid max-md:px-4 print:static print:min-h-0 print:px-2 print:py-1')} data-band>
              <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
                {j.job ? <button type="button" onClick={() => s.open({ t: 'job', id: j.key })} className="min-w-0 break-words text-left font-display text-[1.0625rem] font-bold leading-6 tracking-[-0.01em] text-ink outline-none hover:underline focus-visible:underline" data-open-name>{j.name}</button> : <span className="font-display text-[1.0625rem] font-bold leading-6 tracking-[-0.01em] text-ink" data-open-name>{j.name}</span>}
                {j.facts.length > 0 && <span className={cn('min-w-0 break-words text-[0.875rem] leading-6 text-ink-2', j.at === 'hold' && 'text-bad-700')} data-open-facts>{j.facts.join(' · ')}</span>}
              </span>
              <span className="shrink-0 text-[0.875rem] leading-6 tnum text-muted" data-open-count>{countOf(j.lines)} open</span>
            </div>
            <Lines j={j} one={who === 'all' ? undefined : (who as PersonKey)} />
          </section>
        ))}
        {!list.length && <div className="px-5 py-12 text-center text-[0.9375rem] text-muted" data-open-empty>{all.length ? 'Nothing open here.' : 'Nothing is open on any job.'}</div>}
        {/* the rest of the open jobs, so nobody wonders where one went */}
        {at === 'all' && who === 'all' && clear.length > 0 && <div className="border-t border-line-2 px-5 py-3.5 text-[0.875rem] leading-6 text-muted max-md:px-4 print:px-2" data-open-clear><span className="font-medium text-ink-2">Nothing open on {clear.length === 1 ? '1 job' : `${clear.length} jobs`}: </span>{clear.map((x) => x.name).join(', ')}</div>}
      </div>
    </Page>
  )
}
