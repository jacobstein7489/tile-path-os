/* ================= the crew list (the site manager → the office) =================
 * Every project in progress with who's there and how many people, for today or the next work day: what was said last is filled in,
 * he changes what's different and sends it. It's emailed to the office.
 * (Dec 31, 12:23, Jacob: "where he's supposed to send. It's a little messy. If you can make it a little cleaner… He wants to take it off
 * from in progress. So you got to give him access to adjust whether it's progress, on hold, etc.") One line a job: its name, who's
 * there, where it's up to, how many. Each is tapped to change it. A job put on hold, at its touch-ups or finished is off the list right
 * there. Why nobody's there and its touch-ups are small under its name, only when there's something to say. The other jobs wait behind
 * Add a job */
import * as React from 'react'
import { Check, ChevronDown, ChevronLeft, HardHat, Minus, Plus, Send } from 'lucide-react'
import { useStore, meOf } from '@/tileos/store'
import { Avatar, Button } from '@/tileos/components/ui/core'
import { Menu, MenuItem, MenuLabel, Modal } from '@/tileos/components/ui/overlay'
import { FitLine } from '@/tileos/components/ui/fit'
import { cn } from '@/tileos/lib/utils'
import { useSmall } from '@/tileos/lib/phone'
import { PUBLISHED } from '@/tileos/lib/save'
import { CREWS, PEOPLE, type Job, type PersonKey } from '@/tileos/data/model'
import { TODAY, dayShort } from '@/tileos/lib/today'
import { addPunch, setPunch } from './flows'
import { NO_CREW_WHY, goingOn, sendCrewReport } from './flows2'
import { crewMailPeople, crewMailTo, crewMailWords } from './mailout'
import { crewDay, crewLines, crewStart, crewWhen } from './mytasks'
import { OtherJobs } from './rounds'
import { StatusMenu, STATUS_WORD, statusOf, type StatusKey } from './status'
import { ListHead } from './winhead'

/** a job's touch-ups: each one still open, a tap on its circle and it's fixed (to be checked); a line to add one */
function CrewTouchups({ jobId }: { jobId: string }) {
  const s = useStore()
  const open = s.punch.filter((p) => p.jobId === jobId && (p.status === 'open' || p.status === 'working'))
  const [text, setText] = React.useState('')
  const [adding, setAdding] = React.useState(!open.length)
  const add = () => { const t = text.trim(); if (!t) return; addPunch(jobId, t.replace(/^./, (c) => c.toUpperCase()), ''); setText('') }
  return (
    <div className="flex flex-col pb-1" data-crew-touchups={jobId}>
      {open.map((p) => (
        <div key={p.id} className="flex min-h-8 items-center gap-2.5" data-crew-touchup={p.id}>
          <button type="button" onClick={() => setPunch(p.id, 'verify')} aria-label={`Fixed · ${p.text}`} title="Fixed. The site manager checks it" className="inline-flex h-[1.125rem] w-[1.125rem] shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#cfc8bc] text-transparent transition hover:border-ok-600 hover:text-ok-600" data-crew-touchup-fixed><Check className="h-3 w-3" strokeWidth={3} /></button>
          <FitLine text={p.where && p.where !== 'To place' ? `${p.text} · ${p.where}` : p.text} className="min-w-0 flex-1 text-[0.875rem] text-ink-2" data-crew-touchup-words />
        </div>
      ))}
      {adding ? (
        <form onSubmit={(e) => { e.preventDefault(); add() }} className="mt-1 flex items-center gap-2" data-crew-touchup-add-form>
          <input autoFocus value={text} onChange={(e) => setText(e.target.value)} onBlur={() => { if (!text.trim() && open.length) setAdding(false) }} placeholder="What to touch up" aria-label="Add a touch-up" className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-white px-3 text-[0.9375rem] text-ink outline-none focus:border-brand-300 focus:ring-2 focus:ring-brand-100 max-sm:text-[1rem]" data-crew-touchup-input />
          <button type="submit" disabled={!text.trim()} className="h-10 shrink-0 rounded-lg bg-brand-600 px-4 text-[0.875rem] font-semibold text-white disabled:opacity-40" data-crew-touchup-save>Add</button>
        </form>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="inline-flex h-8 items-center gap-1.5 self-start text-[0.8125rem] font-semibold text-brand-700" data-crew-touchup-add><Plus className="h-3.5 w-3.5" />Add a touch-up</button>
      )}
    </div>
  )
}

/** how many people: one less, the number, one more */
function Count({ n, onChange, job }: { n: number; onChange: (n: number) => void; job: string }) {
  const btn = 'inline-flex h-10 w-10 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-wash active:bg-wash-2 disabled:text-[#c9c3b8] max-sm:h-11 max-sm:w-11'
  return (
    <div className="inline-flex shrink-0 items-center rounded-full border border-line bg-white" role="group" aria-label={`How many people · ${job}`} data-stepper>
      <button type="button" aria-label="One less" disabled={!n} onClick={() => onChange(Math.max(0, n - 1))} className={btn}><Minus className="h-4 w-4" /></button>
      <span className={cn('w-7 text-center text-[1rem] font-semibold tnum', n ? 'text-ink' : 'text-muted')} data-crew-n>{n}</span>
      <button type="button" aria-label="One more" onClick={() => onChange(Math.min(30, n + 1))} className={btn}><Plus className="h-4 w-4" /></button>
    </div>
  )
}

type Row = ReturnType<typeof crewLines>[number] & { /** where the job was up to when it came on this list */ was: StatusKey }
/* a computer: one line, its columns under their names, what's small right before them. A phone, or beside a list: who and where under
   the name, how many across from it */
const COLS = '@[480px]/crew:grid-cols-[minmax(0,1fr)_auto_9rem_9rem_7rem]'
const TAP = 'inline-flex min-h-8 max-w-full items-center gap-1 rounded-md text-left text-[0.875rem] text-ink-2 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-brand-200 max-sm:min-h-9 max-sm:text-[0.9375rem] [&>svg]:h-3.5 [&>svg]:w-3.5 [&>svg]:shrink-0 [&>svg]:opacity-60'
const SMALL = 'inline-flex min-h-7 items-center whitespace-nowrap gap-0.5 rounded-md text-[0.8125rem] text-muted outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-brand-200 max-sm:min-h-9 max-sm:text-[0.875rem] [&>svg]:h-3.5 [&>svg]:w-3.5 [&>svg]:opacity-60'

export function CrewReportModal({ taskId, level, day: day0 }: { taskId?: string; level: number; day?: string }) {
  const s = useStore()
  const small = useSmall()
  /* who gets it: the people it's emailed to (Settings → Automations → Crew list) — only those with an email, the same
     ones the email counts — else it stays in the app, for the office */
  const meK = meOf(s.role)
  const mailed = s.rules.crewMail?.off ? [] : crewMailPeople(s).filter((p) => !!s.team.find((m) => m.key === p)?.email).sort((a, b) => (a === meK ? -1 : b === meK ? 1 : 0))
  const nm = (p: PersonKey) => (p === meK ? 'you' : PEOPLE[p]?.short || p)
  const goesTo = mailed.length > 3 ? `Emailed to ${mailed.slice(0, 2).map(nm).join(', ')} and ${mailed.length - 2} more`
    : mailed.length ? `Emailed to ${mailed.length === 1 ? nm(mailed[0]) : `${mailed.slice(0, -1).map(nm).join(', ')} and ${nm(mailed[mailed.length - 1])}`}`
    : `It goes to ${PEOPLE[meOf('owner')]?.short || 'the office'}`
  /* the day it's for: the one it was opened for, else today's until the evening and the next work day's after */
  const [day] = React.useState(() => day0 || crewDay())
  const today = day === TODAY
  const at = (id: string): StatusKey => (s.jobs[id] ? statusOf(s.jobs[id]) : 'done')
  /* filled in: what was sent for that day already, else the last number sent for each job — 0 when it isn't known.
     By crew, the same order as the email: each crew's jobs together */
  const [rows, setRows] = React.useState<Row[]>(() => crewLines(s, day).map((r) => ({ ...r, was: at(r.jobId) }))
    .sort((a, b) => (PEOPLE[a.crew]?.name || '~').localeCompare(PEOPLE[b.crew]?.name || '~') || (s.jobs[a.jobId]?.name || '').localeCompare(s.jobs[b.jobId]?.name || '')))
  /* put on hold, at its touch-ups, finished: off the list (undone, it's back) */
  const list = rows.filter((r) => { const k = at(r.jobId); return !!s.jobs[r.jobId] && (k === 'progress' || k === r.was) })
  const [adding, setAdding] = React.useState(false), [tu, setTu] = React.useState('')
  /* before it goes: the email itself, as everyone will get it — Back to change a number, Send */
  const [look, setLook] = React.useState(false)
  const mail = look ? crewMailWords(s, list, day) : null
  const people = list.reduce((n, r) => n + r.workers, 0), on = list.filter((r) => r.workers > 0).length
  const set = (id: string, p: Partial<Row>) => setRows((x) => x.map((r) => (r.jobId === id ? { ...r, ...p } : r)))
  const crews = CREWS.filter((c) => PEOPLE[c])
  /* (Dec 24, Jacob: "it's easy to add more jobs") one job, or a whole group of them */
  const add = (ids: string[]) => setRows((x) => [...x.filter((r) => !ids.includes(r.jobId)), ...ids.filter((id) => s.jobs[id]).map((jobId): Row => {
    const j = s.jobs[jobId], inst = s.prep[jobId]?.installer
    return { jobId, crew: (((inst && inst !== 'tbd' ? inst : undefined) || j.crew || crews[0]) as PersonKey), workers: crewStart(s, jobId, day), note: '', why: undefined, was: at(jobId) }
  })])
  /** what its status says: people sent to a job that waits, or that hasn't started, put it in progress */
  const stands = (j: Job, n: number) => { const k = statusOf(j); return n && k === 'hold' ? 'Back on' : n && k === 'coming' ? 'Starting' : STATUS_WORD[k] }
  return (
    <Modal
      level={level}
      size="lg"
      onClose={s.close}
      title={`Where the crews are ${crewWhen(day)}`}
      inlineClose
      header={<ListHead kind={{ icon: <HardHat />, label: 'Crew list' }} title={`Where the crews are ${crewWhen(day)}`} sub={`${dayShort(day)}. ${goesTo}.`} who={meK} me={meK} attrs={{ 'data-crew-head': '' }} />}
      bodyClass="px-6 py-5 max-sm:px-4"
      footer={
        <>
          <span className="text-[0.84375rem] text-muted max-sm:hidden">{on} {on === 1 ? 'project' : 'projects'} · {people} {people === 1 ? 'person' : 'people'}</span>
          {look
            ? <Button className="ml-auto" variant="ghost" icon={<ChevronLeft className="h-4 w-4" />} onClick={() => setLook(false)} data-crew-back>Back</Button>
            : <Button className="ml-auto max-sm:hidden" variant="ghost" onClick={s.close}>Later</Button>}
          {look
            ? <Button variant="primary" className={cn(small && 'h-12 flex-1 text-[1rem]')} disabled={!list.length} icon={<Send className="h-4 w-4" />} onClick={() => { sendCrewReport(taskId, list.map(({ was: _was, ...r }) => r), day); s.close() }} data-crew-send>Send it</Button>
            : <Button variant="primary" className={cn(small && 'h-12 flex-1 text-[1rem]')} disabled={!list.length} onClick={() => setLook(true)} data-crew-preview>{small ? `See it · ${people} ${people === 1 ? 'person' : 'people'}` : 'See it before it goes'}</Button>}
        </>
      }
    >
      {look && mail ? (
        <div className="-mx-6 -my-5 max-sm:-mx-4" data-crew-look>
          <div className="border-b border-line-2 bg-wash px-6 py-2.5 text-[0.8125rem] text-muted max-sm:px-4">{crewMailTo(s).length ? <>Emailed to {crewMailTo(s).length} {crewMailTo(s).length === 1 ? 'person' : 'people'} · </> : null}<b className="font-semibold text-ink">{mail.subject}</b></div>
          <div className="[&_img]:max-w-[110px]" data-crew-mail dangerouslySetInnerHTML={{ __html: mail.html.split(`${PUBLISHED}/`).join('/') }} />
        </div>
      ) : (
      <div className="@container/crew -mx-6 -my-5 max-sm:-mx-4" data-crew-report={list.length}>
        {list.length > 0 && <div className={cn('hidden h-10 items-center gap-x-4 px-6 text-[0.8125rem] font-semibold text-ink-2 @[480px]/crew:grid', COLS)} data-crew-cols><span className="col-span-2">Job</span><span>Installer</span><span>Status</span><span className="text-center">People</span></div>}
        {list.map((r) => {
          const j = s.jobs[r.jobId], name = j.name
          const fix = s.punch.filter((p) => p.jobId === r.jobId && (p.status === 'open' || p.status === 'working')).length
          const nobody = !r.workers && goingOn(j) && !j.hold, why = NO_CREW_WHY.find((w) => w.k === r.why)?.l, shown = tu === r.jobId
          return (
            <div key={r.jobId} className={cn('grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-t border-line-2 px-6 py-1.5 max-sm:px-4 max-sm:py-2.5 @[480px]/crew:min-h-[3.5rem] @[480px]/crew:[&>*]:row-start-1', COLS)} data-crew-job={r.jobId}>
              <button type="button" onClick={() => s.open({ t: 'job', id: r.jobId })} className="min-w-0 self-center text-left outline-none hover:underline focus-visible:underline" data-crew-name><FitLine text={name} className="block text-[1rem] font-semibold leading-snug text-ink" /></button>
              <div className="flex justify-end @[480px]/crew:col-start-5 @[480px]/crew:justify-center"><Count n={r.workers} onChange={(n) => set(r.jobId, { workers: n })} job={name} /></div>
              <div className="col-span-2 flex min-w-0 flex-wrap items-center gap-x-5 @[480px]/crew:contents">
                <span className="min-w-0 @[480px]/crew:col-start-3 @[480px]/crew:row-start-1">
                  <Menu align="start" width={240} trigger={<button type="button" className={TAP} aria-label={`Who’s there · ${name}`} data-crew-who={r.jobId}><Avatar who={r.crew} size={20} /><span className="min-w-0 truncate pl-1">{PEOPLE[r.crew]?.short || 'Installer'}</span><ChevronDown /></button>}>
                    <MenuLabel>Who’s there</MenuLabel>
                    {crews.map((c) => <MenuItem key={c} icon={<Avatar who={c} size={20} />} checked={c === r.crew} onSelect={() => set(r.jobId, { crew: c })} data-crew-pick={c}>{PEOPLE[c].name}</MenuItem>)}
                  </Menu>
                </span>
                <span className="min-w-0 @[480px]/crew:col-start-4 @[480px]/crew:row-start-1">
                  <StatusMenu job={j} more={!fix && <MenuItem icon={<Plus className="h-4 w-4" />} onSelect={() => setTu(r.jobId)} data-crew-add-touchup>Add a touch-up</MenuItem>}
                    trigger={<button type="button" className={TAP} aria-label={`Where it’s up to · ${name}`} data-crew-status={statusOf(j)}><span className="min-w-0">{stands(j, r.workers)}</span><ChevronDown /></button>} />
                </span>
                {(nobody || fix > 0 || r.note) && (
                  <span className="flex min-w-0 flex-wrap items-center gap-x-5 @[480px]/crew:col-start-2 @[480px]/crew:row-start-1 @[480px]/crew:flex-nowrap @[480px]/crew:pr-2" data-crew-more>
                    {/* (Dec 8) a job going on with nobody there: why, and the GC hears it from us (it's on Today, the words ready) */}
                    {nobody && (
                      <Menu align="start" width={260} trigger={<button type="button" className={SMALL} aria-label={`Why nobody’s there · ${name}`} data-crew-why={r.jobId}>{why || 'Why nobody?'}<ChevronDown /></button>}>
                        <MenuLabel>Why nobody’s there. The GC gets told</MenuLabel>
                        {NO_CREW_WHY.map((w) => <MenuItem key={w.k} checked={r.why === w.k} onSelect={() => set(r.jobId, { why: w.k })} data-crew-why-pick={w.k}>{w.l}</MenuItem>)}
                      </Menu>
                    )}
                    {fix > 0 && <button type="button" onClick={() => setTu(shown ? '' : r.jobId)} aria-expanded={shown} className={SMALL} data-crew-fix={fix}>{fix} {fix === 1 ? 'touch-up' : 'touch-ups'}<ChevronDown className={cn('transition-transform', shown && 'rotate-180')} /></button>}
                    {r.note && r.note !== why && <span className="min-w-0 break-words text-[0.8125rem] leading-snug text-muted" data-crew-note>{r.note}</span>}
                  </span>
                )}
              </div>
              {shown && <div className="col-span-full @[480px]/crew:!row-start-2"><CrewTouchups jobId={r.jobId} /></div>}
            </div>
          )
        })}
        {!list.length && <div className="px-6 py-8 text-center text-[0.875rem] text-muted max-sm:px-4">No project has a crew {today ? 'today' : crewWhen(day) === 'tomorrow' ? 'tomorrow' : `on ${crewWhen(day)}`}.</div>}
        {/* a crew at a job that isn't here: the other jobs, by where they're at */}
        {adding ? <OtherJobs on={list.map((r) => s.jobs[r.jobId])} add={add} />
          : <button type="button" onClick={() => setAdding(true)} className="row-hover flex min-h-[3.25rem] w-full items-center gap-2 border-t border-line-2 px-6 text-left text-[0.9375rem] font-semibold text-brand-700 max-sm:px-4" data-crew-add><Plus className="h-4 w-4" />Add a job</button>}
      </div>
      )}
    </Modal>
  )
}
