/* Where the project is, like a parcel's tracking: Approved · Getting ready · Crew scheduled · Installing · Touch-ups ·
 * Closed. (Dec 9, 23:39) Each stage is its own button: its bar, its name, and under it what it's at ("1 of 7 done",
 * "Starts Dec 28 · 18 days", "47% · Ends Dec 18"). A tap opens that stage: what's in it, and the one thing to do there.
 * On a phone: the bars (each one a tap), and the one going on in words under them. */
import * as React from 'react'
import { useStore, type Store } from '@/tileos/store'
import { Pop } from '@/tileos/components/ui/overlay'
import { Button, Avatar } from '@/tileos/components/ui/core'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, fmtMoney, type Job, type PersonKey } from '@/tileos/data/model'
import { md, dayShort, daysBetween, TODAY } from '@/tileos/lib/today'
import { tracksFor, lineOf, problemsOf, bookingOf, stepShort, leadWords, type LineStep, type LineKey, type TrackView } from '../tracks'
import { installerOf } from '../upcoming'
import { pictureOf } from '../progressbill'
import { whenOf } from '../projectlist'
import { readyForCrew } from '../flows'
import { hasProgress } from './progress-tab'
import { seesMoney, type BoardTab } from './board'

type Bit = { t: string; tone?: 'bad' | 'warn' }
const noDay = (d?: string) => (d || '').replace(/^[A-Z][a-z]{2},\s*/, '')
/** green when it's done — the same green as everywhere a thing is done */
const DONE_BAR = 'bg-[#34c759]'

/** the day the crew starts (or was to), and how far off it is */
function startOf(s: Store, job: Job): { iso?: string; label?: string } {
  const b = bookingOf(s, job)
  const iso = b?.start || s.prep[job.id]?.targetISO
  return { iso, label: iso ? undefined : job.dates?.start }
}

/** what a stage is at, in a few words — under its name on the bar */
export function bitsOf(s: Store, job: Job, x: LineStep, tracks: TrackView[], problems: number): Bit[] {
  const money = seesMoney(s.role)
  switch (x.key) {
    case 'approved': return x.date ? [{ t: x.date }] : []
    case 'ready': {
      if (x.state === 'done') return [{ t: x.date ? `Done ${x.date}` : 'Done' }]
      const done = tracks.filter((t) => t.state === 'done').length
      /* (Dec 24, Jacob: "0 out of 7… no one knows what the hell those means") what's left, in words */
      const left = tracks.length - done
      return [{ t: left ? `${left} ${left === 1 ? 'step' : 'steps'} left` : 'All done' }, ...(problems ? [{ t: `${problems} ${problems === 1 ? 'problem' : 'problems'}`, tone: 'bad' as const }] : [])]
    }
    case 'crew': {
      if (x.state === 'later') return [{ t: 'After getting ready' }]
      if (x.state !== 'done') return [{ t: 'Pick the days' }]
      const b = bookingOf(s, job)
      const crew = (b?.crew || job.crew || installerOf(s, job)) as PersonKey | undefined
      const day = b ? md(b.start) : noDay(job.dates?.start)
      return [crew ? { t: PEOPLE[crew]?.short || '' } : null, day ? { t: day } : null].filter(Boolean) as Bit[]
    }
    case 'install': {
      if (x.state === 'done') return [{ t: noDay(x.sub) || 'Done' }]
      if (x.state !== 'later') return (x.sub || '').split(' · ').filter(Boolean).map((w) => ({ t: w, tone: /^Was to end/.test(w) ? 'warn' as const : undefined }))
      /* (Dec 10) the day it starts and how far off — it was on the project's top line */
      const st = startOf(s, job)
      if (!st.iso) return [{ t: st.label ? `Starts ${noDay(st.label)}` : 'No start date yet' }]
      const n = daysBetween(TODAY, st.iso)
      if (n < 0) return [{ t: `Was to start ${md(st.iso)}`, tone: 'warn' }]
      return [{ t: `Starts ${md(st.iso)}` }, { t: n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `${n} days` }]
    }
    case 'punch': {
      const all = s.punch.filter((p) => p.jobId === job.id)
      const open = all.filter((p) => p.status !== 'verified').length
      if (x.state === 'done') return [{ t: all.length ? 'All checked' : 'None' }]
      if (x.state === 'later') return open ? [{ t: `${open} open` }] : []
      const back = whenOf(s, job).text
      return [{ t: open ? `${open} open` : 'None open' }, ...(back ? [{ t: back }] : [])]
    }
    case 'closed': {
      if (x.state === 'done') return [{ t: 'Paid and closed' }]
      if (x.state === 'later') return []
      const pic = pictureOf(s, job.id)
      return money ? [{ t: `${pic.billedPct}% billed` }, { t: `${pic.paidPct}% paid` }] : [{ t: 'The final bill' }]
    }
  }
}

const Bits = ({ bits }: { bits: Bit[] }) => (
  <>{bits.map((b, i) => <React.Fragment key={i}>{i > 0 && '\u00a0· '}<span className={cn('whitespace-nowrap', b.tone === 'bad' ? 'font-medium text-bad-600' : b.tone === 'warn' ? 'font-medium text-warn-700' : '')} {...(b.tone === 'bad' ? { 'data-stands-problems': b.t.replace(/\D/g, '') } : {})}>{b.t}</span></React.Fragment>)}</>
)

/** how far a stage's bar is filled */
function fillOf(x: LineStep, tracks: TrackView[]): number {
  if (x.state === 'done') return 100
  if (x.state === 'later') return 0
  if (x.key === 'install') return x.link ?? 0
  if (x.key === 'ready' && tracks.length) return Math.round((tracks.filter((t) => t.state === 'done').length / tracks.length) * 100)
  return 50
}

export function StageLine({ job, onTab }: { job: Job; /** a tab of the project (Progress, Billing, To do) */ onTab?: (t: BoardTab) => void }) {
  const s = useStore()
  const tracks = tracksFor(s, job)
  const line = lineOf(s, job, tracks)
  const problems = problemsOf(s, job).length
  const at = line.findIndex((x) => x.state === 'now' || x.state === 'bad')
  const cur = at >= 0 ? line[at] : undefined
  const [open, setOpen] = React.useState<LineKey | null>(null)
  /* the one going on: its problems too, in red (getting ready counts them itself) — the same count as everywhere */
  const prob: Bit[] = problems ? [{ t: `${problems} ${problems === 1 ? 'problem' : 'problems'}`, tone: 'bad' }] : []
  const own = (x: LineStep) => bitsOf(s, job, x, tracks, problems)
  const bits = (x: LineStep) => (x === cur && x.key !== 'ready' ? [...own(x), ...prob] : own(x))
  /* the phone's line: the one going on — and, getting ready, the day it starts (its problems last) */
  const start = own(line.find((x) => x.key === 'install')!)
  /* (Dec 25) the days are said once, in the facts over it (Dates) — not again here; a day gone by still says so */
  const noDays = (b: Bit[]) => b.filter((y) => !/^(Ends|Starts) /.test(y.t))
  const curBits = !cur ? [] : noDays(cur.key === 'ready' ? own(cur) : cur.key === 'crew' ? [...own(cur), ...prob] : bits(cur))
  /* who installs it: their circle and name (a tap: the installer); none yet, while it's still to be done: a tap picks one */
  const crew = (installerOf(s, job) || job.crew) as PersonKey | undefined
  const canPeople = !['client', 'crew'].includes(s.role)
  const closed = ['closeout', 'complete'].includes(job.stage)
  const crewChip = crew && PEOPLE[crew]
    ? <button type="button" onClick={() => s.open({ t: 'installerwin', jobId: job.id })} title="The installer" className="-my-0.5 inline-flex shrink-0 items-center gap-1.5 rounded-full py-0.5 pl-0.5 pr-2 text-[0.875rem] font-medium text-ink-2 transition-colors hover:bg-wash-2 max-sm:p-0.5" data-project-installer aria-label={`The installer · ${PEOPLE[crew].short}`}><Avatar who={crew} size={22} /><span className="max-sm:hidden">{PEOPLE[crew].short}</span></button>
    : !closed && canPeople
      ? <button type="button" onClick={() => s.open({ t: 'installerwin', jobId: job.id })} title="Pick the installer" className="-my-0.5 inline-flex shrink-0 items-center gap-1.5 rounded-full py-0.5 pl-0.5 pr-2 text-[0.875rem] text-muted transition-colors hover:bg-wash-2 hover:text-brand-700 max-sm:p-0.5" data-project-installer="none" aria-label="Pick the installer"><span className="inline-flex h-[1.375rem] w-[1.375rem] rounded-full border border-dashed border-[#b7b7bc]" aria-hidden /><span className="max-sm:hidden">No installer</span></button>
      : null
  return (
    <div className="mt-3" data-project-line>
      <ol className="grid grid-cols-6 gap-1.5" aria-label="Where the project is">
        {line.map((x, i) => {
          const on = i === at
          const b = bits(x)
          return (
            <li key={x.key} className="min-w-0" data-stage-key={x.key} data-state={x.state} aria-current={on ? 'step' : undefined}>
              <Pop open={open === x.key} onOpenChange={(v) => setOpen(v ? x.key : null)} sheet width={x.key === 'ready' ? 360 : 340} align={i > 3 ? 'end' : 'start'}
                trigger={
                  <button type="button" aria-label={`${x.label}${b.length ? ` · ${b.map((y) => y.t).join(' · ')}` : ''}`} title={`${x.label}${b.length ? ` · ${b.map((y) => y.t).join(' · ')}` : ''}`} data-stage-open={x.key}
                    className="group/stage block w-full min-w-0 rounded-full py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-brand-200 max-sm:py-2.5">
                    <span className={cn('block h-1.5 overflow-hidden rounded-full bg-wash-2 transition-colors group-hover/stage:bg-wash-3', open === x.key && 'bg-wash-3')}>
                      {/* green when it's done, blue as far as it's got — a problem is said in red under it, not by the bar */}
                      <span className={cn('block h-full rounded-full transition-[width] duration-500', x.state === 'done' ? DONE_BAR : 'bg-brand-500')} style={{ width: `${Math.max(fillOf(x, tracks), on ? 8 : 0)}%` }} />
                    </span>
                  </button>
                }>
                <StageCard job={job} x={x} tracks={tracks} problems={problems} current={on} close={() => setOpen(null)} onTab={onTab} />
              </Pop>
            </li>
          )
        })}
      </ol>
      {/* (Dec 24) the one going on, in words — a tap opens it too; who installs it at the end of the line */}
      {/* (Dec 25) the installer is in the facts over it (Installer), with its name */}
      {cur && (
        <div className="flex min-w-0 items-center gap-3">
          <button type="button" onClick={() => setOpen(cur.key)} className="min-w-0 flex-1 text-left text-[0.875rem] leading-snug text-muted max-sm:text-[0.8125rem]" data-stage-phone data-stage-now>
            <b className="font-semibold text-ink">{cur.label}</b>{curBits.length ? '\u00a0· ' : ''}<Bits bits={curBits} />
          </button>
        </div>
      )}
    </div>
  )
}

/* ---------------- a stage, opened ---------------- */
const ROWS = 'mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-[0.84375rem] leading-5'
const R_NAME = 'text-muted'
const R_VAL = 'min-w-0 break-words font-medium text-ink'
const LINKISH = 'text-left font-medium text-ink hover:text-brand-700'

function StageCard({ job, x, tracks, problems, current, close, onTab }: { job: Job; x: LineStep; tracks: TrackView[]; problems: number; current: boolean; close: () => void; onTab?: (t: BoardTab) => void }) {
  const s = useStore()
  const role = s.role
  const money = seesMoney(role)
  const office = ['owner', 'pm', 'office'].includes(role)
  const go = (m: Parameters<Store['open']>[0]) => { close(); s.open(m) }
  const tab = (t: BoardTab) => { close(); onTab?.(t) }
  const b = bookingOf(s, job)
  const crew = (b?.crew || installerOf(s, job) || job.crew) as PersonKey | undefined
  const est = s.estimates.find((e) => e.jobId === job.id && e.status === 'approved')
  const state = x.state === 'done' ? (x.key === 'approved' ? x.date || 'Done' : x.date ? `Done ${x.date}` : 'Done') : x.state === 'later' ? 'Not yet' : 'Now'
  const actions: React.ReactNode[] = []
  let body: React.ReactNode = null

  if (x.key === 'approved') {
    const pic = pictureOf(s, job.id)
    body = (
      <dl className={ROWS}>
        {est && <><dt className={R_NAME}>Estimate</dt><dd className={R_VAL}>{est.id}</dd></>}
        {money && pic.contract > 0 && <><dt className={R_NAME}>Price</dt><dd className={cn(R_VAL, 'tnum')}>{fmtMoney(pic.contract)}{pic.changes ? <span className="font-normal text-muted"> · {fmtMoney(pic.changes)} in changes</span> : null}</dd></>}
        <dt className={R_NAME}>Client</dt><dd className={R_VAL}>{job.client}</dd>
      </dl>
    )
    if (est && !['crew', 'site', 'client'].includes(role)) actions.push(<Button key="e" size="sm" onClick={() => go({ t: 'estimate', id: est.id })} data-stage-action="estimate">Open the estimate</Button>)
  }

  if (x.key === 'ready') {
    /* each part of getting ready: where it's at — a tap opens it on its step */
    body = (
      <ul className="-mx-2 mt-2 flex flex-col" data-stage-parts>
        {tracks.map((t) => {
          const k = t.lead?.key || [...t.steps].reverse().find((v) => v.state === 'done')?.key || t.steps[0]?.key
          /* what's next on it ("Enter paperwork") — where that's only its own name again ("Site check"), whose it is */
          const next = t.lead ? stepShort(s, job, t.lead) : ''
          const lw = leadWords(s, job, t)
          const words = t.state === 'done' ? 'Done'
            : t.lead?.state === 'wait' ? lw.top
              : next.toLowerCase() !== t.label.toLowerCase() ? next
                : t.state === 'later' ? 'Later' : [lw.top, lw.sub].filter(Boolean).join(' · ') || 'To do'
          return (
            <li key={t.key}>
              <button type="button" disabled={!k} onClick={() => k && go({ t: 'step', jobId: job.id, k })} data-stage-part={t.key} data-part-state={t.state}
                className="flex w-full min-w-0 items-center gap-2.5 rounded-lg px-2 py-[0.4375rem] text-left text-[0.84375rem] transition-colors hover:bg-wash">
                <span className={cn('h-2 w-2 shrink-0 rounded-full', t.state === 'done' ? DONE_BAR : t.state === 'bad' ? 'bg-bad-500' : t.state === 'later' ? 'bg-wash-3' : 'bg-brand-500')} aria-hidden />
                <span className={cn('min-w-0 flex-1 break-words', t.state === 'done' ? 'text-ink-2' : 'font-medium text-ink')}>{t.label}</span>
                <span className={cn('min-w-0 max-w-[55%] break-words text-right text-[0.8125rem]', t.state === 'bad' ? 'font-medium text-bad-600' : t.state === 'done' ? 'text-faint' : 'text-muted')}>{words}</span>
              </button>
            </li>
          )
        })}
      </ul>
    )
    if (x.state !== 'done' && onTab) actions.push(<Button key="t" size="sm" onClick={() => tab('stands')} data-stage-action="todo">See what’s left</Button>)
  }

  if (x.key === 'crew') {
    const free = x.state === 'now'
    body = (
      <>
        <dl className={ROWS}>
          <dt className={R_NAME}>Installer</dt>
          <dd className={R_VAL}>{crew
            ? <button type="button" className={LINKISH} onClick={() => go({ t: 'installerwin', jobId: job.id })}>{PEOPLE[crew]?.name || PEOPLE[crew]?.short}</button>
            : <button type="button" className="text-left font-normal text-muted hover:text-brand-700" onClick={() => go({ t: 'installerwin', jobId: job.id })}>Not picked yet</button>}</dd>
          <dt className={R_NAME}>Days</dt>
          <dd className={R_VAL}>{b ? <>{dayShort(b.start)} – {dayShort(b.end)}{b.status === 'pending' ? <span className="font-normal text-warn-700"> · waiting for his OK</span> : null}</> : <span className="font-normal text-muted">Not on the calendar yet</span>}</dd>
        </dl>
        {x.state === 'later' && <p className="mt-3 text-[0.8125rem] leading-snug text-muted">The crew is booked once getting ready is done. {tracks.filter((t) => t.state === 'done').length} of {tracks.length} done so far.</p>}
      </>
    )
    if (b) actions.push(<Button key="b" size="sm" onClick={() => go({ t: 'booking', id: b.id })} data-stage-action="booking">Open the booking</Button>)
    else if (free && office) actions.push(<Button key="s" size="sm" variant="primary" onClick={() => { close(); readyForCrew(job.id); s.open({ t: 'assign', jobId: job.id }) }} data-stage-action="schedule">Schedule the crew</Button>)
  }

  if (x.key === 'install') {
    const st = startOf(s, job)
    const pct = job.stage === 'installation' ? job.pct ?? 0 : x.state === 'done' ? 100 : 0
    const end = b?.end
    body = (
      <>
        {x.state === 'now' && (
          <div className="mt-3 flex items-center gap-3">
            <span className="block h-1.5 flex-1 overflow-hidden rounded-full bg-wash-2"><span className="block h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} /></span>
            <span className="text-[0.84375rem] font-semibold tnum text-ink">{pct}%</span>
          </div>
        )}
        <dl className={ROWS}>
          <dt className={R_NAME}>{x.state === 'later' ? 'Starts' : 'Started'}</dt>
          <dd className={R_VAL}>{x.state === 'later' ? (st.iso ? <>{dayShort(st.iso)}{(() => { const n = daysBetween(TODAY, st.iso!); return n > 1 ? <span className="font-normal text-muted"> · {n} days</span> : n < 0 ? <span className="font-normal text-warn-700"> · {-n} {n === -1 ? 'day' : 'days'} late</span> : <span className="font-normal text-muted"> · {n === 0 ? 'today' : 'tomorrow'}</span> })()}</> : st.label ? noDay(st.label) : <span className="font-normal text-muted">No start date yet</span>) : x.date || noDay(job.dates?.start) || '—'}</dd>
          {(end || job.dates?.finish) && <><dt className={R_NAME}>{x.state === 'done' ? 'Finished' : 'Ends'}</dt><dd className={cn(R_VAL, x.state === 'now' && end && end < TODAY && 'text-warn-700')}>{end ? dayShort(end) : noDay(job.dates?.finish)}</dd></>}
          {crew && <><dt className={R_NAME}>Installer</dt><dd className={R_VAL}>{PEOPLE[crew]?.name || PEOPLE[crew]?.short}</dd></>}
        </dl>
      </>
    )
    if (onTab && hasProgress(s, job)) actions.push(<Button key="p" size="sm" onClick={() => tab('progress')} data-stage-action="progress">See the progress</Button>)
  }

  if (x.key === 'punch') {
    const all = s.punch.filter((p) => p.jobId === job.id)
    const open = all.filter((p) => p.status !== 'verified')
    const fixed = open.filter((p) => p.status === 'verify').length
    const back = whenOf(s, job).text
    body = all.length ? (
      <>
        <dl className={ROWS}>
          <dt className={R_NAME}>Open</dt><dd className={cn(R_VAL, 'tnum')}>{open.length}{fixed ? <span className="font-normal text-muted"> · {fixed} fixed, to check</span> : null}</dd>
          {back && <><dt className={R_NAME}>Return visit</dt><dd className={R_VAL}>{back.replace(/^Back /, '')}</dd></>}
        </dl>
        {open.length > 0 && (
          <ul className="mt-2.5 flex flex-col gap-1 text-[0.84375rem] leading-snug text-ink-2" data-stage-touchups>
            {open.slice(0, 3).map((p) => <li key={p.id} className="break-words">{p.text}{p.where ? <span className="text-muted"> · {p.where.split(' · ')[0]}</span> : null}</li>)}
            {open.length > 3 && <li className="text-muted">and {open.length - 3} more</li>}
          </ul>
        )}
      </>
    ) : <p className="mt-3 text-[0.84375rem] leading-snug text-muted">{x.state === 'later' ? 'After the installing: what’s left to fix, with its pictures.' : 'None logged yet.'}</p>
    if (all.length || x.state !== 'later') actions.push(<Button key="o" size="sm" onClick={() => go({ t: 'touchups', jobId: job.id })} data-stage-action="touchups">Open the touch-ups</Button>)
  }

  if (x.key === 'closed') {
    const pic = pictureOf(s, job.id)
    body = money ? (
      <dl className={ROWS}>
        <dt className={R_NAME}>Billed</dt><dd className={cn(R_VAL, 'tnum')}>{fmtMoney(pic.billed)} <span className="font-normal text-muted">· {pic.billedPct}%</span></dd>
        <dt className={R_NAME}>Paid</dt><dd className={cn(R_VAL, 'tnum')}>{fmtMoney(pic.paid)} <span className="font-normal text-muted">· {pic.paidPct}%</span></dd>
        {pic.retainage > 0 && <><dt className={R_NAME}>Held back</dt><dd className={cn(R_VAL, 'tnum')}>{fmtMoney(pic.retainage)}</dd></>}
      </dl>
    ) : <p className="mt-3 text-[0.84375rem] leading-snug text-muted">{x.state === 'done' ? 'Paid and closed.' : 'After the touch-ups: the final bill, then it’s closed.'}</p>
    if (money && onTab) actions.push(<Button key="m" size="sm" onClick={() => tab('billing')} data-stage-action="billing">Open billing</Button>)
  }

  return (
    <div className="max-sm:px-5 max-sm:pb-6 max-sm:pt-3" data-stage-card={x.key}>
      <div className="flex min-w-0 items-baseline gap-3">
        <h4 className="min-w-0 text-[0.9375rem] font-semibold text-ink">{x.label}</h4>
        <span className={cn('ml-auto shrink-0 text-[0.8125rem]', x.state === 'later' ? 'text-faint' : x.state === 'done' ? 'text-muted' : problems && x.key === 'ready' ? 'font-medium text-bad-600' : 'font-medium text-brand-700')}>
          {x.key === 'ready' && x.state !== 'done' && problems ? `${problems} ${problems === 1 ? 'problem' : 'problems'}` : state}
        </span>
      </div>
      {body}
      {(actions.length > 0 || (current && office)) && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line-2 pt-3">
          {/* where it's up to, said straight out — for the one going on */}
          {current && office && <button type="button" onClick={() => go({ t: 'catchup', id: job.id })} className="text-[0.8125rem] font-semibold text-brand-700 hover:underline" data-stage-change>Update where it’s up to</button>}
          <span className="ml-auto flex flex-wrap gap-2">{actions}</span>
        </div>
      )}
    </div>
  )
}
