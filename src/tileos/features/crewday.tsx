/* (Dec 15, Jacob: "I want to see yesterday's, the day before — every day where we had people. And what if I want to
 * modify it?") Each day's crew list on the Schedule: the week shows, under each day, how many people worked; tap the
 * day: who was where, how many, as it was sent (who sent it and when). Today's and the next work day's can be changed
 * the way they're sent (it's emailed again, and the 7 AM email is the new one); a day gone by can be fixed (the record
 * only: nothing is emailed). */
import * as React from 'react'
import { HardHat, Minus, Plus, Send, X } from 'lucide-react'
import { useStore, meOf, type Store } from '@/tileos/store'
import { Avatar, Button } from '@/tileos/components/ui/core'
import { Modal } from '@/tileos/components/ui/overlay'
import { SearchSelect } from '@/tileos/components/ui/select'
import { PEOPLE, CREWS, type PersonKey } from '@/tileos/data/model'
import type { CrewLine, CrewSent } from '@/tileos/lib/crewmail'
import { TODAY, addDays, dayShort, dayLongFull, isoFromLabel } from '@/tileos/lib/today'
import { cn } from '@/tileos/lib/utils'
import { nextWorkDay, crewHour } from './mytasks'
import { fixCrewDay } from './flows2'
import { askDelete } from '@/tileos/components/ui/sure'

/** the list kept for a day: its own (Dec 15 on), else the one kept in the settings that first day */
export const sentFor = (s: Pick<Store, 'rules' | 'crewDays'>, day: string): CrewSent | undefined => s.crewDays?.[day] || s.rules.crewSent?.[day]
type Row = CrewLine
type Listed = { rows: Row[]; jobs: Record<string, any>; by?: string; on?: string; time?: string; fixed?: CrewSent['fixed']; added?: boolean }
type Src = Pick<Store, 'rules' | 'jobs' | 'crewDays' | 'hist'>

/* ---- the lists sent before each day's was kept: read back out of each project's history ("Crew for Tue, Dec 8 ·
   Leo Russo, 3 people", the evening before; "Crew report · Leo Russo, 3 people on site", that morning) ---- */
const PLAN = /^Crew for (?:[A-Z][a-z]{2}, )?([A-Z][a-z]{2} \d{1,2}(?:, \d{4})?) · (?:nobody there|(.+), (\d+) (?:person|people))$/
const MORNING = /^Crew report · (?:nobody on site today|(.+), (\d+) (?:person|people) on site)$/
const keyOf = (name?: string) => {
  const n = (name || '').replace(/’s crew$/, '').trim()
  const k = (Object.keys(PEOPLE) as PersonKey[]).find((x) => PEOPLE[x]?.name === n || PEOPLE[x]?.short === n)
  return { crew: k || '', name: k ? undefined : n || undefined }
}
type Heard = Row & { by: string; on: string; morning: boolean }
const heardMemo = new WeakMap<object, Record<string, Heard[]>>()
function heard(hist: Store['hist']): Record<string, Heard[]> {
  const hit = heardMemo.get(hist)
  if (hit) return hit
  const days: Record<string, Heard[]> = {}
  Object.entries(hist || {}).forEach(([jobId, list]) => {
    const seen = new Set<string>()
    /* the newest first: a list sent again, or that morning's, is the one that stands */
    ;(list || []).forEach((h) => {
      const t = h.title || ''
      const p = PLAN.exec(t)
      const m = p ? null : MORNING.exec(t)
      if (!p && !m) return
      const day = p ? isoFromLabel(p[1]) : isoFromLabel(h.date)
      if (!day || seen.has(day)) return
      seen.add(day)
      const name = p ? p[2] : m![1]
      const n = Number((p ? p[3] : m![2]) || 0)
      ;(days[day] ||= []).push({ jobId, ...keyOf(name), workers: n, note: h.detail || '', by: h.who, on: isoFromLabel(h.date) || day, morning: !!m })
    })
  })
  heardMemo.set(hist, days)
  return days
}
/** that day's list: as it was sent (or fixed); one sent before they were kept, out of the projects' history */
export function crewListOf(s: Src, day: string): Listed | null {
  const k = sentFor(s, day)
  if (k?.rows?.length) return { rows: k.rows, jobs: { ...s.jobs, ...(k.jobs || {}) }, by: k.by, on: k.on, time: k.time, fixed: k.fixed, added: k.added }
  let h = (heard(s.hist)[day] || []).filter((r) => s.jobs[r.jobId])
  /* sent that morning too: that one's the day's list (a project left off it isn't there) */
  if (h.some((r) => r.morning)) h = h.filter((r) => r.morning)
  if (!h.length) return null
  const rows = [...h].sort((a, b) => (b.workers > 0 ? 1 : 0) - (a.workers > 0 ? 1 : 0) || (s.jobs[a.jobId]?.name || '').localeCompare(s.jobs[b.jobId]?.name || ''))
  const last = [...h].sort((a, b) => b.on.localeCompare(a.on))[0]
  /* the time it went out: on the project, while it's still that day's */
  const at = Object.values(s.jobs).map((j) => (j.onSite?.day === day ? j.onSite : j.crewPlan?.day === day ? j.crewPlan : undefined)).find((c) => c?.time)
  return { rows: rows.map(({ by: _b, on: _o, morning: _m, ...r }) => r), jobs: s.jobs, by: last.by, on: last.on, time: at?.on === last.on ? at.time : undefined }
}
/** how many people worked that day, by its list (none sent: null) */
export function peopleOn(s: Src, day: string): number | null {
  const l = crewListOf(s, day)
  return l ? l.rows.reduce((n, r) => n + (r.workers > 0 ? r.workers : 0), 0) : null
}
/** "today at 7:40 AM", "yesterday at 6:12 PM", "Fri, Dec 11 at 6:05 PM" */
function whenWords(on?: string, time?: string) {
  if (!on) return ''
  const when = on === TODAY ? 'today' : on === addDays(TODAY, -1) ? 'yesterday' : dayShort(on)
  return time ? `${when} at ${time}` : when
}
const nameOf = (k?: string) => (k ? PEOPLE[k as PersonKey]?.short || PEOPLE[k as PersonKey]?.name || '' : '')
/** a line's crew: his short name (one no longer on the team: the name it was sent with) */
const crewName = (r: Row) => nameOf(r.crew) || r.name || ''

export function CrewDayModal({ day, level }: { day: string; level: number }) {
  const s = useStore()
  const list = crewListOf(s, day)
  const me = meOf(s.role)
  /* whoever sends it, and the admin */
  const canSend = s.role === 'site' || s.role === 'owner'
  /* today's and the next work day's go out (emailed); one gone by is only fixed */
  const sendable = day === TODAY || day === nextWorkDay(TODAY)
  const past = day < TODAY
  const [edit, setEdit] = React.useState(false)
  const [rows, setRows] = React.useState<Row[]>([])
  /* fixing it starts from the list as it is now */
  const startEdit = () => { setRows(list?.rows.map((r) => ({ ...r })) || []); setEdit(true) }
  const on = (edit ? rows : list?.rows || []).filter((r) => r.workers > 0)
  const people = on.reduce((n, r) => n + r.workers, 0)
  const jobName = (id: string) => list?.jobs[id]?.name || s.jobs[id]?.name || 'A project'
  const set = (i: number, p: Partial<Row>) => setRows((x) => x.map((r, k) => (k === i ? { ...r, ...p } : r)))
  /* a project to add: being worked on, or any other one (most recent first) */
  const addable = Object.values(s.jobs).filter((j) => !rows.some((r) => r.jobId === j.id) && !['request', 'estimating', 'proposal', 'followup'].includes(j.stage)).sort((a, b) => (a.stage === 'installation' ? -1 : 0) - (b.stage === 'installation' ? -1 : 0) || a.name.localeCompare(b.name))
  const crews = CREWS.filter((c) => PEOPLE[c])
  const who = (k?: string) => (k === me ? 'you' : nameOf(k) || 'someone')
  /* who sent it and when; changed after: who and when (put in after the day: just that) */
  const sentLine = !list ? '' : list.added && list.fixed ? `Added by ${who(list.fixed.by)} ${whenWords(list.fixed.on, list.fixed.time)}` : [
    list.by ? `Sent by ${who(list.by)} ${whenWords(list.on, list.time)}` : '',
    list.fixed ? `fixed by ${who(list.fixed.by)} ${whenWords(list.fixed.on, list.fixed.time)}` : '',
  ].filter(Boolean).join(' · ')
  const hour = crewHour(s)
  return (
    <Modal
      level={level}
      size="md"
      onClose={s.close}
      title={`Crews · ${dayLongFull(day)}`}
      sub={list || edit ? `${on.length} ${on.length === 1 ? 'project' : 'projects'} · ${people} ${people === 1 ? 'person' : 'people'}${sentLine && !edit ? ` · ${sentLine}` : ''}` : day > TODAY ? 'Not sent yet' : 'Nothing was sent for this day'}
      footer={edit ? (
        <>
          <Button variant="ghost" className="ml-auto" onClick={() => setEdit(false)}>Cancel</Button>
          <Button variant="primary" onClick={() => { fixCrewDay(day, rows, list ? { by: list.by, on: list.on, time: list.time } : undefined); setEdit(false) }} data-crewday-save>Save</Button>
        </>
      ) : canSend ? (
        sendable
          ? <Button variant="primary" className="ml-auto" icon={list ? undefined : <Send />} onClick={() => s.open({ t: 'crewreport', day })} data-crewday-change>{list ? 'Change it' : 'Send it'}</Button>
          : past ? <Button variant="primary" className="ml-auto" onClick={startEdit} data-crewday-fix>{list ? 'Fix it' : 'Add it'}</Button> : null
      ) : null}
    >
      <div className="-mx-6 -my-5 max-sm:-mx-4" data-crewday={day}>
        {(edit ? rows : list?.rows || []).map((r, i) => (
          <div key={r.jobId} className="flex items-center gap-3 border-b border-line-2 px-6 py-2.5 max-sm:px-4" data-crewday-row={r.jobId}>
            {PEOPLE[r.crew as PersonKey] ? <Avatar who={r.crew as PersonKey} size={28} /> : <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-wash text-[0.6875rem] font-semibold text-muted">{(r.name || '').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}</span>}
            <span className="min-w-0 flex-1">
              <span className="block break-words text-[0.9375rem] font-semibold leading-snug text-ink">{jobName(r.jobId)}</span>
              {edit ? (
                <SearchSelect label="Who" value={r.crew} options={crews.map((c) => ({ key: c, label: PEOPLE[c].name }))} onChange={(k) => set(i, { crew: k, name: undefined })} search={false} width={220}
                  trigger={<button type="button" className="text-[0.8125rem] font-medium text-brand-700 hover:underline" data-crewday-who>{crewName(r) || 'Who?'}</button>} />
              ) : (
                <span className="block break-words text-[0.8125rem] text-muted">{[crewName(r), r.note].filter(Boolean).join(' · ')}</span>
              )}
            </span>
            {edit ? (
              <span className="flex shrink-0 items-center gap-1.5">
                <button type="button" aria-label="One less" onClick={() => set(i, { workers: Math.max(0, r.workers - 1) })} className="flex h-8 w-8 items-center justify-center rounded-full border border-line text-ink-2 hover:bg-wash"><Minus className="h-3.5 w-3.5" /></button>
                <span className="w-6 text-center text-[0.9375rem] font-semibold tnum text-ink" data-crewday-n>{r.workers}</span>
                <button type="button" aria-label="One more" onClick={() => set(i, { workers: r.workers + 1 })} className="flex h-8 w-8 items-center justify-center rounded-full border border-line text-ink-2 hover:bg-wash"><Plus className="h-3.5 w-3.5" /></button>
                <button type="button" aria-label="Delete" title="Delete" onClick={() => askDelete(`Delete ${crewName(r) || 'this line'}?`, () => setRows((x) => x.filter((_, k) => k !== i)))} className="ml-1 flex h-8 w-8 items-center justify-center rounded-full text-faint hover:bg-wash hover:text-ink"><X className="h-4 w-4" /></button>
              </span>
            ) : (
              <span className={cn('shrink-0 text-[0.875rem] tnum', r.workers > 0 ? 'text-ink-2' : 'text-muted')}>{r.workers > 0 ? `${r.workers} ${r.workers === 1 ? 'person' : 'people'}` : 'Nobody'}</span>
            )}
          </div>
        ))}
        {edit && (
          <div className="px-6 py-3 max-sm:px-4">
            <SearchSelect label="Another project" value="" options={addable.map((j) => ({ key: j.id, label: j.name }))} searchPlaceholder="Type a project"
              onChange={(id) => { const j = s.jobs[id]; const inst = s.prep[id]?.installer; setRows((x) => [...x, { jobId: id, crew: ((inst && inst !== 'tbd' ? inst : undefined) || j?.crew || crews[0]) as string, workers: 2, note: '' }]) }}
              trigger={<button type="button" className="inline-flex h-9 items-center gap-2 text-[0.875rem] font-semibold text-brand-700" data-crewday-add><Plus className="h-4 w-4" />Another project</button>} />
          </div>
        )}
        {!edit && !list && (
          <div className="flex flex-col items-center gap-2 px-6 py-10 text-center" data-crewday-empty>
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-wash text-muted"><HardHat className="h-5 w-5" /></span>
            <span className="text-[0.875rem] text-muted">{day > TODAY ? `It comes up for ${s.role === 'site' ? 'you' : nameOf(meOf('site')) || 'the site manager'} at ${hour > 12 ? hour - 12 : hour} ${hour >= 12 ? 'PM' : 'AM'} the evening before.` : past && canSend ? 'Add who was where that day, for the record.' : 'Nobody sent where the crews were.'}</span>
          </div>
        )}
      </div>
    </Modal>
  )
}
