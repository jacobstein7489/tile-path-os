/* (Dec 15, Jacob: "I want to see yesterday's, the day before — every day where we had people. And what if I want to
 * modify it?") Each day's crew list on the Schedule: the week shows, under each day, how many people worked; tap the
 * day: who was where, how many, as it was sent (who sent it and when). Today's and the next work day's can be changed
 * the way they're sent (it's emailed again, and the 7 AM email is the new one); a day gone by can be fixed (the record
 * only: nothing is emailed). */
import * as React from 'react'
import { HardHat, Minus, Plus, Send, X } from 'lucide-react'
import { useStore, meOf } from '@/tileos/store'
import { Avatar, Button } from '@/tileos/components/ui/core'
import { Modal } from '@/tileos/components/ui/overlay'
import { SearchSelect } from '@/tileos/components/ui/select'
import { PEOPLE, CREWS, type PersonKey } from '@/tileos/data/model'
import { TODAY, dayLongFull } from '@/tileos/lib/today'
import { cn } from '@/tileos/lib/utils'
import { nextWorkDay, crewHour } from './mytasks'
import { crewListOf, crewName, nameOf, sentWords, type Row } from './crewsaid'
import { fixCrewDay } from './flows2'
import { askDelete } from '@/tileos/components/ui/sure'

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
  const sentLine = sentWords(list, me)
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
