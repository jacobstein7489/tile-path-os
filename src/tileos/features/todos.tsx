/* A project's to-dos, one person's — the window behind the one line on Today ("7018 Kiln Lane · To do · Wrap up ·
 * Take in tiles"): everything right here, no second page — its tick (done, quietly; the last one says so), its words
 * (tap them to change them), who (tap the circle: the same Who as everywhere), its day (tap it to move it), and ···
 * (delete it; its notes and history if you need them). (Dec 28) Done: it leaves the list, and "2 done" at the end has
 * it (ui/donefold). One more is added right under what's left. */
import { askDelete } from '@/tileos/components/ui/sure'
import * as React from 'react'
import { Check, ChevronRight, ListTodo, Plus, MoreHorizontal, Trash2, History, CalendarDays, UserRound } from 'lucide-react'
import { useStore, meOf, addHist, kindOfTask as histKind, NOW, clockNow, watchingOf } from '@/tileos/store'
import { Modal, Menu, MenuItem, MenuSep } from '@/tileos/components/ui/overlay'
import { Button, Avatar } from '@/tileos/components/ui/core'
import { DoneFold, useTickOff } from '@/tileos/components/ui/donefold'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import type { Task } from '@/tileos/data/work'
import { TODAY, isoFromLabel, labelFromIso } from '@/tileos/lib/today'
import { ListHead, WhoMenu, WhenPop, WIN_LIST_ROW, WIN_LIST_GRID, WIN_TICK, WIN_CELLS, WIN_MORE } from './winhead'
import { removeTask, editTask } from './taskshare'
import { insidePeople } from './steps-ui'
import { lateBy } from './mytasks'
import { ownWindow, theseTodos, todosOf, touchupsWords } from './todokinds'

/** done — quietly (the tick says it); the last one on the list: "All done" */
function tick(id: string, last: boolean) {
  const S = useStore.getState()
  S.commit((s) => {
    const t = s.tasks.find((x) => x.id === id)
    if (!t) return
    const me = meOf(s.role)
    t.state = 'done'
    t.doneAt = 'Just now'
    t.doneOn = TODAY
    ;(t.log ||= []).push({ date: NOW, time: clockNow(), who: me, text: 'Marked done' })
    if (t.jobId) addHist(s, t.jobId, { who: me, kind: histKind(t.type), title: `Done · ${t.title}` })
    /* whoever gave it or watches it hears it's done */
    const hear = Array.from(new Set([t.owner, ...(t.also || []), ...watchingOf(t)].filter((p): p is PersonKey => !!p && p !== me)))
    if (hear.length) s.notices.unshift({ id: 'nt' + Date.now(), jobId: t.jobId, text: `Done · ${t.title} · ${PEOPLE[me]?.short || 'someone'}`, when: 'Just now', kind: 'field', unread: true, open: { t: 'task', id: t.id }, for: hear })
  }, last ? 'All done!' : undefined, last ? { tone: 'done' } : undefined)
}

/** (Dec 8) ticked by mistake: not done after all — back on the list, the same as before */
function untick(id: string) {
  useStore.getState().commit((s) => {
    const t = s.tasks.find((x) => x.id === id)
    if (!t || t.state !== 'done') return
    t.state = 'now'
    delete t.doneAt
    delete t.doneOn
    ;(t.log ||= []).push({ date: NOW, time: clockNow(), who: meOf(s.role), text: 'Back to needs action' })
  }, 'Not done after all', { tone: 'wait' })
}
/** (Dec 8) all of them to someone else, in one go — the same as handing one on: theirs now, and they hear it once */
function handAll(ids: string[], owner: PersonKey) {
  useStore.getState().commit((s) => {
    const me = meOf(s.role)
    const ts = s.tasks.filter((x) => ids.includes(x.id) && x.state !== 'done')
    ts.forEach((t) => {
      t.owner = owner
      if (owner !== me) { t.given = new Date().toISOString(); t.givenBy = me } else { delete t.given; delete t.givenBy }
      if (t.also?.includes(owner)) { t.also = t.also.filter((p) => p !== owner); if (!t.also.length) delete t.also }
      if (t.followers?.includes(owner)) { t.followers = t.followers.filter((p) => p !== owner); if (!t.followers.length) delete t.followers }
      ;(t.log ||= []).push({ date: NOW, who: me, text: `Handed to ${PEOPLE[owner]?.name || owner}` })
    })
    if (owner !== me && ts.length) s.notices.unshift({ id: 'ng' + Date.now(), jobId: ts[0].jobId || undefined, text: `New from ${PEOPLE[me]?.short || 'the office'}: ${ts.length === 1 ? ts[0].title : `${ts.length} to-dos at ${s.jobs[ts[0].jobId]?.name || 'a project'}`}`, when: 'Just now', kind: 'field', unread: true, open: ts.length === 1 ? { t: 'task', id: ts[0].id } : { t: 'todos', jobId: ts[0].jobId, who: owner, ids: ts.map((t) => t.id) }, for: [owner] })
  }, `Handed to ${PEOPLE[owner]?.short || 'them'}`)
}
/** (Dec 8) all of them to another day, in one go */
function moveAll(ids: string[], due: string) {
  ids.forEach((id) => useStore.getState().setTaskDue(id, due))
}
/** its day, in words: "Today", "Fri", "3 days late" */
const dayOf = (t: Task): { text: string; late: boolean } => {
  const iso = isoFromLabel(t.due)
  if (!iso) return { text: t.due || '', late: false }
  return iso < TODAY ? { text: lateBy(iso), late: true } : { text: labelFromIso(iso), late: false }
}

export function TodosModal({ jobId, who, ids, level }: { jobId: string; who: PersonKey; /** the ones its line on Today stands for (none: every plain one of his there) */ ids?: string[]; level: number }) {
  const s = useStore()
  const job = s.jobs[jobId]
  /* one added here goes on this list too */
  const [more, setMore] = React.useState<string[]>([])
  const { open, done } = ids ? theseTodos(s, [...ids, ...more], who) : todosOf(s, jobId, who)
  const [words, setWords] = React.useState('')
  const me = meOf(s.role)
  const add = () => {
    const v = words.trim()
    if (!v) return
    const role = (s.team.find((m) => m.key === who)?.role || s.role) as any
    const had = new Set(s.tasks.map((t) => t.id))
    s.addTask({ jobId, title: v, type: 'Setup', owner: who, for: [role], due: 'Today', state: 'now', tone: 'info' })
    const made = useStore.getState().tasks.find((t) => !had.has(t.id))
    if (made) setMore((l) => [...l, made.id])
    setWords('')
  }
  if (!job) return null
  const all = open.length + done.length
  return (
    <Modal
      level={level}
      size="md"
      onClose={s.close}
      title="To-dos"
      inlineClose
      header={<ListHead kind={{ icon: <ListTodo />, label: 'To-dos' }} place={job.name} onPlace={() => s.open({ t: 'job', id: job.id })} title={open.length ? `${open.length} left` : all ? (all === 1 ? 'Done' : `All ${all} done`) : 'No to-dos yet'} who={who} me={me} when="Today" attrs={{ 'data-todos-head': '' }}
        /* (Dec 8) Who and When on top: every one still open, in one go — handed on, the list goes with them */
        whoPick={open.length ? { people: insidePeople(s), me, current: who, onPick: (p) => { if (p === who) return; const his = open.map((t) => t.id); handAll(his, p); s.close(); s.open({ t: 'todos', jobId, who: p, ...(ids ? { ids: his } : {}) }) } } : undefined}
        whenPick={open.length ? { value: 'Today', onPick: (v) => moveAll(open.map((t) => t.id), v) } : undefined} />}
    >
      <div className="-mx-6 -mb-3 -mt-2 max-sm:-mx-4 [&>*:first-child]:border-t-0" data-todos={jobId}>
        {open.map((t) => <TodoLine key={t.id} t={t} last={open.length === 1} top={who} />)}
        {/* one more, right here — on the same line as the words above it */}
        <div className={cn(WIN_LIST_ROW, 'py-1.5')}>
          <div className="grid min-h-9 grid-cols-[1rem_minmax(0,1fr)_auto] items-center gap-x-2.5">
            <Plus className="h-4 w-4 justify-self-center text-brand-600" aria-hidden />
            <input value={words} onChange={(e) => setWords(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} placeholder="Add a to-do" aria-label="Add a to-do"
              className="h-9 min-w-0 rounded-md bg-transparent text-[0.9375rem] text-ink outline-none placeholder:text-faint" data-todos-add />
            {words.trim() ? <Button size="sm" variant="primary" onClick={add}>Add</Button> : <span />}
          </div>
        </div>
        <DoneFold n={done.length} className="border-t border-line-2 px-6 max-sm:px-4">{done.map((t) => <TodoLine key={t.id} t={t} last={false} />)}</DoneFold>
      </div>
    </Modal>
  )
}

/** one to-do in the window: tick · its words (tap: change them) · who (tap the circle) · its day (tap: move it) · ···
 *  (Dec 28) The person and the day the window's top says already aren't said again on every line: one short line each.
 *  To move or hand on just one: ··· → Who and when shows them on its line */
export function TodoLine({ t, last, top }: { t: Task; last: boolean; /** whose list the window's top says it is, for today */ top?: PersonKey }) {
  const s = useStore()
  const me = meOf(s.role)
  const d = dayOf(t)
  const isDone = t.state === 'done'
  const [editing, setEditing] = React.useState(false)
  const [words, setWords] = React.useState(t.title)
  const save = () => { const v = words.trim(); setEditing(false); if (v && v !== t.title) editTask(t.id, { title: v }); else setWords(t.title) }
  const people = insidePeople(s)
  const lastNow = React.useRef(last)
  lastNow.current = last
  const [going, tickOff] = useTickOff(() => tick(t.id, lastNow.current))
  const line = React.useRef<HTMLDivElement>(null)
  const checked = isDone || going
  /* finished in its own window (its touch-ups, a step, what to bring…): the line opens it */
  const own1 = ownWindow(s, t), openIt = () => s.open({ t: 'task', id: t.id })
  const touch = own1 ? s.punch.filter((p) => p.taskId === t.id) : []
  const [own, setOwn] = React.useState(false)
  const noWho = isDone || (!own && !!top && t.owner === top), noDay = isDone || (!own && !!top && /^today$/i.test(d.text))
  /* who — the same Who as everywhere; its day — tap it to move it */
  const whoBtn = (
    <WhoMenu pick={{ people, me, current: t.owner, onPick: (p) => s.reassignTask(t.id, p) }}
      trigger={<button type="button" aria-label={`Who does it · ${t.title}`} title={PEOPLE[t.owner]?.name} className="inline-flex h-8 w-8 shrink-0 items-center justify-center justify-self-center rounded-full transition hover:bg-wash-2 max-sm:h-7 max-sm:w-7" data-todos-who><Avatar who={t.owner} size={22} /></button>} />
  )
  const whenBtn = (cls?: string) => (
    <WhenPop pick={{ value: t.due, onPick: (v) => s.setTaskDue(t.id, v) }}
      trigger={<button type="button" aria-label={`When · ${t.title}`} className={cn('inline-flex h-8 shrink-0 items-center rounded-md px-2 text-[0.8125rem] tnum transition hover:bg-wash-2 max-sm:h-7', d.late ? 'font-medium text-bad-600' : 'text-muted', cls)} data-todos-when>{d.text || <CalendarDays className="h-3.5 w-3.5 text-faint" />}</button>} />
  )
  return (
    <div ref={line} className={WIN_LIST_ROW} data-todos-line={t.id} data-done={isDone ? '' : undefined}>
    <div className={WIN_LIST_GRID}>
      {/* its tick — a bigger spot to tap than it looks */}
      <button type="button" onClick={() => (isDone ? untick(t.id) : own1 ? openIt() : tickOff(line.current))} aria-label={isDone ? `Not done · ${t.title}` : own1 ? `Open · ${t.title}` : `Done · ${t.title}`} title={isDone ? 'Ticked by mistake? Tap: not done' : undefined}
        className={cn(WIN_TICK, checked ? 'bg-ok-500 text-white' : 'border-[0.09375rem] border-[#cfc9be] hover:border-brand-500 hover:bg-brand-50', going && 'check-pop')} data-todos-tick>
        {checked && <Check className="h-3 w-3" strokeWidth={3} />}
      </button>
      {/* its words, whole — tap them to change them right here */}
      {editing ? (
        <textarea autoFocus value={words} rows={Math.min(4, Math.max(1, Math.ceil(words.length / 55)))} onChange={(e) => setWords(e.target.value)} onBlur={save}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); save() } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setWords(t.title); setEditing(false) } }}
          aria-label="What the to-do is" className="-my-1 w-full min-w-0 resize-none rounded-lg border border-brand-300 bg-white px-2 py-1 text-[0.9375rem] text-ink outline-none ring-[0.1875rem] ring-brand-50" data-todos-words-edit data-editing />
      ) : (
        <button type="button" disabled={isDone} onClick={own1 ? openIt : () => { setWords(t.title); setEditing(true) }} title={isDone || own1 ? undefined : 'Tap to change the words'}
          className={cn('-mx-1.5 min-w-0 rounded-md px-1.5 py-1 text-left text-[0.9375rem] leading-snug transition enabled:hover:bg-wash-2', own1 ? 'enabled:cursor-pointer' : 'enabled:cursor-text', isDone ? 'text-ink-2' : 'text-ink')} data-todos-words {...(own1 ? { 'data-todos-own-window': '' } : {})}>
          <span className="break-words">{t.title}{touch.length > 0 && <span className="text-muted">, {touchupsWords(touch).replace(/^[A-Z]/, (c) => c.toLowerCase())}</span>}</span>
        </button>
      )}
      {/* who, and its day — each in its own column, straight down every line (a phone: under the words) */}
      <div className={cn(WIN_CELLS, noWho && noDay && 'max-sm:hidden')}>
        {noWho ? <span className="max-sm:hidden" /> : <span className="flex min-w-0 items-center justify-center max-sm:-ml-1.5 max-sm:gap-1" data-todos-who-cell>{whoBtn}<span className="text-[0.8125rem] text-muted sm:hidden">{PEOPLE[t.owner]?.short}</span></span>}
        {noDay ? <span className="max-sm:hidden" /> : <span className={cn('flex min-w-0 items-center justify-end max-sm:justify-start', noWho && 'max-sm:-ml-2')} data-todos-when-cell>{!noWho && <span className="text-[0.8125rem] text-faint sm:hidden" aria-hidden>·</span>}{whenBtn('-mr-2 max-sm:mr-0')}</span>}
      </div>
      {own1 ? <button type="button" onClick={openIt} aria-label={`Open ${t.title}`} className={cn('inline-flex h-8 w-8 shrink-0 items-center justify-center justify-self-end rounded-lg text-faint transition hover:bg-wash-2 hover:text-ink max-sm:h-7', WIN_MORE)} data-todos-go><ChevronRight className="h-4 w-4" /></button> : <Menu align="end" width={240} trigger={<button type="button" aria-label={`More for ${t.title}`} className={cn('inline-flex h-8 w-8 shrink-0 items-center justify-center justify-self-end rounded-lg text-faint transition hover:bg-wash-2 hover:text-ink max-sm:h-7', WIN_MORE)} data-todos-more><MoreHorizontal className="h-4 w-4" /></button>}>
        <MenuItem icon={<History className="h-4 w-4" />} onSelect={() => s.open({ t: 'task', id: t.id })} data-todos-open>Notes and history</MenuItem>
        {!isDone && !own && noWho && <MenuItem icon={<UserRound className="h-4 w-4" />} onSelect={() => setOwn(true)} data-todos-own>Who and when</MenuItem>}
        <MenuSep />
        <MenuItem danger icon={<Trash2 className="h-4 w-4" />} onSelect={() => askDelete('Delete this to-do?', () => removeTask(t.id), t.title)} data-todos-delete>Delete</MenuItem>
      </Menu>}
    </div>
    </div>
  )
}
