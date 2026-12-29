/* Touch-ups and punch lists: log a whole list at once, say who does it and by when.
 * The installer crew (or one of us) gets it; the site manager gets a task to check each item once it's fixed. */
import * as React from 'react'
import { Sparkles, HardHat, Building2, CalendarDays, CheckCheck, Camera, X, Plus, ChevronDown } from 'lucide-react'
import { useStore, meOf, NOW, newTask, addHist, type Store } from '@/tileos/store'
import { Button, Avatar, TextArea, Field, Chip } from '@/tileos/components/ui/core'
import { Modal, DatePresets } from '@/tileos/components/ui/overlay'
import { SearchSelect } from '@/tileos/components/ui/select'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, CREWS, type PersonKey } from '@/tileos/data/model'
import { isOff } from './active'
import { keepMedia } from '@/tileos/lib/files'
import { FormHead, FormRow, FormDetails, PILL, ProjectField, PickedThumbs, DropHint } from './formkit'
import { useDrop } from '@/tileos/lib/dropfiles'
import { installerOf } from './upcoming'
import { fieldPeople } from './steps-ui'
import { askDelete } from '@/tileos/components/ui/sure'

/** a small rounded picker — the same as on a new task */
const CHIP = 'h-8 w-auto max-w-[16.25rem] gap-1.5 rounded-full border-[#d9d3c9] pl-2.5 pr-2.5 text-[0.8125rem] font-medium text-ink-2 [&>span:nth-child(2)]:flex-initial'
/** "Master bath — caulk the tub" → where + what; plain lines go to "To place" */
/* a room's words: "Master bath. Caulk the tub" is the master bath's (a sentence that starts some other way isn't) */
const ROOMISH = /\b(bath|bathroom|kitchen|lobby|foyer|laundry|mudroom|powder|hall|hallway|closet|shower|entry|entrance|basement|stairs?|bedroom|master|guest|pantry|dining|living|office|garage|porch|balcony|terrace|corridor|vestibule|elevator|bath\s*\d+)\b/i
const split = (line: string) => {
  const m = line.match(/^\s*([^—:\-]{2,40})\s*[—:\-]\s*(.+)$/)
  if (m) return { where: m[1].trim(), text: m[2].trim() }
  const d = line.match(/^\s*([^.]{2,30})\.\s+(.+)$/)
  if (d && ROOMISH.test(d[1]) && d[1].trim().split(/\s+/).length <= 4) return { where: d[1].trim(), text: d[2].trim().replace(/^./, (c) => c.toUpperCase()) }
  return { where: 'To place', text: line.trim() }
}

/** (Dec 1) the project's touch-ups list that's still open (the to-do carrying the ones not checked yet) — more go on
 *  it, never a second list */
export function openTouchList(st: { tasks: import('@/tileos/data/work').Task[]; punch: import('@/tileos/data/work').PunchItem[] }, jobId: string) {
  return st.tasks.find((t) => t.jobId === jobId && t.state !== 'done' && st.punch.some((p) => p.taskId === t.id && p.status !== 'verified'))
}
/** a touch-up: where (the room) and what */
export type TouchItem = { where: string; text: string }
/** (Dec 9) touch-ups put on a list that's there, in a change already going on: the items, the to-do's lines, the history */
function pushTouchups(st: Store, taskId: string, items: TouchItem[], ids: string[], o: { owner?: PersonKey; due?: string }) {
  const t = st.tasks.find((x) => x.id === taskId)
  if (!t) return
  const me = meOf(st.role)
  items.forEach((it, i) => st.punch.push({ id: ids[i], jobId: t.jobId, text: it.text, where: it.where, owner: o.owner, status: 'open', ...(o.due ? { due: o.due } : {}), taskId }))
  t.detail = [t.detail, ...items.map((it) => `• ${it.where !== 'To place' ? it.where + ' · ' : ''}${it.text}`)].filter(Boolean).join('\n')
  ;(t.log ||= []).push({ date: NOW, who: me, text: `${items.length} more touch-up${items.length > 1 ? 's' : ''} logged` })
  addHist(st, t.jobId, { who: me, kind: 'field', title: `${items.length} more touch-up${items.length > 1 ? 's' : ''} logged`, detail: o.owner ? PEOPLE[o.owner].name : 'Who does them not decided yet' })
}
/** more touch-ups on a list that's there: the same to-do, the same person and day as the others on it. Their ids */
export function addTouchups(taskId: string, texts: (string | TouchItem)[], o: { owner?: PersonKey; due?: string; quiet?: boolean } = {}): string[] {
  const s = useStore.getState()
  const t0 = s.tasks.find((x) => x.id === taskId)
  if (!t0) return []
  const open = s.punch.filter((p) => p.taskId === taskId && p.status !== 'verified')
  const owner = 'owner' in o ? o.owner : open.find((p) => p.owner)?.owner
  const due = o.due || open.find((p) => p.due)?.due
  /* a line of words is split into where and what ("Master bath. Caulk the tub"); one that says it already stays as it is */
  const items = texts.flatMap((x) => (typeof x === 'string' ? (x.trim() ? [split(x.trim())] : []) : x.text.trim() ? [x] : []))
  const stamp = Date.now()
  const ids = items.map((_, i) => `pu${stamp}${i}`)
  if (!items.length) return []
  s.commit((st) => pushTouchups(st, taskId, items, ids, { owner, due }), o.quiet ? undefined : `${items.length} touch-up${items.length > 1 ? 's' : ''} added`, o.quiet ? { undo: false } : { sub: 'On the same list.', close: true })
  return ids
}
/** (Dec 9) a new touch-ups list on a project, in a change already going on: its items, and the to-do that carries them.
 *  The installer's crew does them and the site manager checks each one; nobody yet: on your own Today to pick who */
export function newTouchList(st: Store, o: { jobId: string; items: TouchItem[]; ids: string[]; tid: string; owner?: PersonKey; due: string; checker: PersonKey }) {
  const { jobId, items, ids, tid, owner, due, checker } = o
  const me = meOf(st.role)
  items.forEach((it, i) => st.punch.push({ id: ids[i], jobId, text: it.text, where: it.where, owner, status: 'open', due, taskId: tid }))
  const crewDoes = !!owner && !!PEOPLE[owner]?.crew
  /* not decided yet: on your own Today — pick who does them, then it goes to them */
  newTask(st, {
    id: tid, jobId, title: !owner ? 'Pick who does the touch-ups' : crewDoes ? `Check the touch-ups when ${PEOPLE[owner].short} is done` : `Fix the touch-ups`,
    type: 'Field', owner: !owner ? me : crewDoes ? checker : owner, for: !owner ? [st.role] : crewDoes ? ['site'] : ['site', 'owner'], state: 'now', due, tone: 'warn',
    where: `${items.length} item${items.length > 1 ? 's' : ''}${crewDoes ? ` · ${PEOPLE[owner!].name}’s crew` : ''}`,
    detail: items.map((it) => `• ${it.where !== 'To place' ? it.where + ' · ' : ''}${it.text}`).join('\n'),
    action: { label: 'Open the list', kind: 'tab:touchups' }, followers: crewDoes || !owner ? [] : [checker],
    log: [{ date: NOW, who: me, text: `${items.length} touch-up${items.length > 1 ? 's' : ''} logged · due ${due}` }],
  } as any)
  addHist(st, jobId, { who: me, kind: 'field', title: `${items.length} touch-up${items.length > 1 ? 's' : ''} logged`, detail: `${owner ? PEOPLE[owner].name : 'Who does them not decided yet'} · due ${due}` })
}
/** (Dec 9) touch-ups from somewhere else (a site visit's "Needs a fix"), in a change already going on: on the project's
 *  open list if there is one (its person, its day) — else a new list, the way + New makes it. Who has them */
export function putTouchups(st: Store, jobId: string, items: TouchItem[], ids: string[]): { owner?: PersonKey; checker?: PersonKey } {
  const list = openTouchList(st, jobId)
  if (list) {
    const open = st.punch.filter((p) => p.taskId === list.id && p.status !== 'verified')
    const owner = open.find((p) => p.owner)?.owner
    pushTouchups(st, list.id, items, ids, { owner, due: open.find((p) => p.due)?.due })
    return { owner }
  }
  const job = st.jobs[jobId]
  const crew = (job ? installerOf(st, job) || job.crew : undefined) as PersonKey | undefined
  const owner = crew && PEOPLE[crew] ? crew : undefined
  const checker = fieldPeople(st, job)[0] || meOf(st.role)
  newTouchList(st, { jobId, items, ids, tid: 't' + Date.now().toString(36), owner, due: 'Today', checker })
  return { owner, checker }
}

type Line = { id: number; text: string; files: File[] }
/** one line of the form: its number, its words, its pictures under them (each with its ✕), the camera to add some —
 *  a picture dropped on it, or pasted while typing it, goes on it */
function PunchRow({ n, files, onFiles, onDropFile, onRemove, children }: { n: number; files: File[]; onFiles: (f: File[]) => void; onDropFile: (i: number) => void; onRemove?: () => void; children: React.ReactNode }) {
  const drop = useDrop(onFiles, { paste: true })
  return (
    <div role="listitem" className={cn('relative flex items-start gap-2 border-t border-line-2 py-1.5 pl-3 pr-2 first:border-t-0', drop.over && 'bg-brand-50 ring-2 ring-inset ring-brand-400')} {...drop.props} data-punch-row={n}>
      <span className="w-5 shrink-0 pt-2.5 text-center text-[0.78125rem] font-semibold tnum text-faint">{n}</span>
      <div className="min-w-0 flex-1">
        {children}
        <PickedThumbs files={files} onRemove={onDropFile} size={40} className="pb-1.5 pt-0.5" />
      </div>
      <label className={cn('mt-0.5 inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg transition', files.length ? 'bg-brand-50 text-brand-600' : 'text-muted hover:bg-wash-2 hover:text-ink')} title="Add photos or a video">
        <Camera className="h-4 w-4" />
        {/* (Dec 10) no capture: a phone asks camera or the photos already on it */}
        <input type="file" accept="image/*,video/*" multiple className="sr-only" aria-label={`Photos for touch-up ${n}`} onChange={(e) => { const l = Array.from(e.target.files || []); e.target.value = ''; onFiles(l) }} />
      </label>
      {onRemove && <button type="button" aria-label={`Delete touch-up ${n}`} onClick={onRemove} className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-faint hover:bg-wash-2 hover:text-ink"><X className="h-4 w-4" /></button>}
    </div>
  )
}
export function PunchNewModal({ jobId: jobId0, into, level }: { jobId?: string; /** more for a list that's already there: they join it (its to-do, its window) — not a second list */ into?: string; level: number }) {
  const s = useStore()
  const [jobId, setJobId] = React.useState(jobId0 || '')
  const job = s.jobs[jobId]
  /* (Dec 1) the project already has a touch-ups list open: these join it — the same to-do, the same window — whether
     they came from the list's own window or from + New */
  const list = into ? s.tasks.find((t) => t.id === into && t.state !== 'done') : jobId ? openTouchList(s, jobId) : undefined
  const listOpen = list ? s.punch.filter((p) => p.taskId === list.id && p.status !== 'verified') : []
  /* one line per touch-up — each with its own photos; it starts with one, Enter (or Another one) adds the next */
  const [rows, setRows] = React.useState<Line[]>([{ id: 1, text: '', files: [] }])
  const next = React.useRef(2)
  const inputs = React.useRef<Record<number, HTMLInputElement | null>>({})
  /* the project's installer does them, its site manager checks them — the next project picked, its own */
  const crew0 = (job ? installerOf(s, job) || job.crew : undefined) as PersonKey | undefined
  const checkers = fieldPeople(s, job)
  /* who does them: the project's installer — or not decided yet (then it's on your Today to pick). Due today unless
     it's moved — like everything new */
  const [who, setWho] = React.useState<PersonKey | 'none'>((list ? listOpen.find((p) => p.owner)?.owner : undefined) || crew0 || 'none')
  const [due, setDue] = React.useState((list && listOpen.find((p) => p.due)?.due) || 'Today')
  const [checker, setChecker] = React.useState<PersonKey>(checkers[0] || meOf(s.role))
  const first = React.useRef(true)
  React.useEffect(() => {
    if (first.current) { first.current = false; return }
    setWho(crew0 || 'none')
    setChecker(checkers[0] || meOf(s.role))
  }, [jobId])
  const filled = rows.filter((r) => r.text.trim())
  const projects = Object.values(s.jobs).filter((j) => !['request', 'estimating', 'proposal', 'followup'].includes(j.stage))
  const setText = (id: number, text: string) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, text } : r)))
  const focusNext = React.useRef<number | null>(null)
  const addRow = (after?: number) => {
    const id = next.current++
    setRows((rs) => { const i = after == null ? rs.length : rs.findIndex((r) => r.id === after) + 1; return [...rs.slice(0, i), { id, text: '', files: [] }, ...rs.slice(i)] })
    /* the new line takes the typing the moment it's there — nothing typed right after Enter is lost */
    focusNext.current = id
  }
  const removeRow = (id: number) => setRows((rs) => (rs.length > 1 ? rs.filter((r) => r.id !== id) : rs))
  /* (Dec 10) the files are copied right away: the picker is emptied for the next pick before the line takes them (it
     used to take them after — and get nothing) */
  const addFiles = (id: number, list: File[]) => { if (list.length) setRows((rs) => rs.map((r) => (r.id === id ? { ...r, files: [...r.files, ...list] } : r))) }
  const dropFile = (id: number, i: number) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, files: r.files.filter((_, k) => k !== i) } : r)))
  /* a picture dropped on the list but not on a line: the last line with words (else the last one) */
  const lastId = () => { const w = rows.filter((r) => r.text.trim()); return (w[w.length - 1] || rows[rows.length - 1]).id }
  const listDrop = useDrop((f) => addFiles(lastId(), f))
  const save = async () => {
    const owner = who === 'none' ? undefined : who
    const me = meOf(s.role)
    const items = filled.map((r) => ({ ...split(r.text), files: r.files }))
    const stamp = Date.now()
    const ids = items.map((_, i) => `pu${stamp}${i}`)
    const photos = async () => {
      /* the photos go with each line, kept with the project's files */
      for (let i = 0; i < items.length; i++) {
        if (!items[i].files.length) continue
        const recs = await keepMedia(jobId, items[i].files, 'Touch-up')
        if (recs.length) useStore.getState().commit((st) => { const x = st.punch.find((y) => y.id === ids[i]); if (x) x.media = [...(x.media || []), ...recs.map((r) => r.id)] })
      }
    }
    /* more for the list that's there: on the same list — the same to-do, the same window, its person and day */
    if (list) {
      const got = addTouchups(list.id, filled.map((r) => r.text))
      got.forEach((id, i) => { ids[i] = id })
      await photos()
      return
    }
    s.commit((st) => newTouchList(st, { jobId, items, ids, tid: 't' + stamp.toString(36), owner, due, checker }), `${items.length} touch-up${items.length > 1 ? 's' : ''} logged`, {
      sub: !owner ? 'On your Today to pick who does them.' : PEOPLE[owner]?.crew ? `${PEOPLE[owner].name}’s crew does them by ${due === 'Today' ? 'today' : due}; ${PEOPLE[checker].short} checks each one.` : `${PEOPLE[owner].short} has them, due ${due === 'Today' ? 'today' : due}.`,
      to: !owner ? [{ who: me, what: `Pick who does the ${items.length} touch-up${items.length > 1 ? 's' : ''}` }] : PEOPLE[owner]?.crew ? [{ who: owner, what: `${items.length} touch-ups · ${due}` }, { who: checker, what: 'Check them when fixed' }] : [{ who: owner, what: `${items.length} touch-ups · ${due}` }],
      close: true,
    })
    await photos()
  }
  return (
    <Modal
      level={level}
      size="md"
      onClose={s.close}
      title={job ? `Touch-ups · ${job.name}` : 'Touch-ups'}
      header={<FormHead k="punch" kicker={jobId0 && job ? job.name : undefined} title="Touch-ups" />}
      bodyClass="px-6 py-5 max-sm:px-4"
      footer={
        <>
          <span className="min-w-0 text-[0.8125rem] text-muted max-sm:hidden" data-punch-says>{list ? `On the project’s list with the ${listOpen.length} there` : who === 'none' ? 'Not decided yet: it goes on your Today to pick' : PEOPLE[who]?.crew ? `${PEOPLE[who].short}’s crew sees them on the phone · ${PEOPLE[checker].short} checks` : filled.length ? `${filled.length} on the list` : 'Enter adds the next one'}</span>
          <div className="ml-auto" aria-hidden />
          <Button variant="primary" icon={list ? <Plus /> : <Sparkles />} disabled={!jobId || !filled.length} onClick={save} data-punch-save>{list ? `Add ${filled.length > 1 ? filled.length + ' ' : ''}to the list` : `Log ${filled.length || ''} touch-up${filled.length === 1 ? '' : 's'}`}</Button>
        </>
      }
    >
      {!jobId0 && <FormRow label="Project"><ProjectField value={jobId} onChange={setJobId} keep={(j) => !['request', 'estimating', 'proposal', 'followup'].includes(j.stage)} autoFocus /></FormRow>}
      <FormRow label="The touch-ups">
      {/* (Dec 10) a picture dragged in — onto its line, or pasted while typing it — goes on that line */}
      <div className="relative overflow-hidden rounded-[0.875rem] border border-line bg-white" role="list" aria-label="The touch-ups" {...listDrop.props} data-punch-list>
        {rows.map((r, i) => (
          <PunchRow key={r.id} n={i + 1} files={r.files} onFiles={(f) => addFiles(r.id, f)} onDropFile={(k) => dropFile(r.id, k)} onRemove={rows.length > 1 ? () => { if (r.text.trim() || r.files.length) askDelete('Delete this touch-up?', () => removeRow(r.id), r.text); else removeRow(r.id) } : undefined}>
            <input
              ref={(el) => { inputs.current[r.id] = el; if (el && focusNext.current === r.id) { focusNext.current = null; el.focus() } }}
              data-autofocus={i === 0 ? true : undefined}
              aria-label={`Touch-up ${i + 1}`}
              value={r.text}
              onChange={(e) => setText(r.id, e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (r.text.trim()) addRow(r.id) } else if (e.key === 'Backspace' && !r.text && rows.length > 1) { e.preventDefault(); removeRow(r.id); const prev = rows[i - 1]; if (prev) setTimeout(() => inputs.current[prev.id]?.focus(), 20) } }}
              placeholder={i === 0 ? 'Master bath. Caulk around the tub' : 'Next one…'}
              className="h-9 w-full min-w-0 bg-transparent text-[0.9375rem] text-ink outline-none placeholder:text-faint max-sm:text-[1rem]"
            />
          </PunchRow>
        ))}
        <button type="button" onClick={() => addRow()} className="flex w-full items-center gap-2 border-t border-line-2 px-3 py-2 text-left text-[0.8125rem] font-semibold text-brand-700 row-hover"><Plus className="h-4 w-4" />Another one</button>
        <DropHint on={listDrop.over} />
      </div>
      </FormRow>
      {/* (Nov 28) filled in for you, one line under the list: who does them and by when, a tap each to change (who
          checks them: the project's site manager — changed in the list itself, if ever) */}
      {/* joining the project's list: its person and day are the list's — nothing to pick */}
      {!list && <FormDetails>
        <SearchSelect label="Who does them" value={who} onChange={(k) => setWho(k as PersonKey | 'none')} options={[{ key: 'none', label: 'Not decided yet', hint: 'On your Today to pick', lead: <span className="inline-flex h-[1.375rem] w-[1.375rem] rounded-full border border-dashed border-[#bdb6aa]" /> }, ...CREWS.filter((c) => !isOff(s, 'crew', c)).sort((a, b) => Number(b === crew0) - Number(a === crew0)).map((c) => ({ key: c, label: PEOPLE[c].name, hint: c === crew0 ? 'The installer on this project' : 'Installer', lead: <Avatar who={c} size={22} /> })), ...checkers.map((p) => ({ key: p, label: PEOPLE[p].name, hint: PEOPLE[p].roleLabel, lead: <Avatar who={p} size={22} /> }))]} width={280}
          trigger={<button type="button" aria-label="Who does them" className={PILL} data-punch-who>{who === 'none' ? <><span className="inline-flex h-[1.375rem] w-[1.375rem] shrink-0 rounded-full border border-dashed border-[#bdb6aa]" /><span>Who does them</span></> : <><Avatar who={who} size={22} /><span className="sr-only">{PEOPLE[who]?.name}</span></>}</button>} />
        <SearchSelect label="Done by" value={due} onChange={setDue} options={['Today', 'Tomorrow', 'Wed', 'Thu', 'Fri', 'Next Mon', 'In 2 weeks'].map((d) => ({ key: d, label: `By ${d === 'Today' || d === 'Tomorrow' ? d.toLowerCase() : d}` }))} search={false} width={220}
          trigger={<button type="button" aria-label="Done by" className={PILL} data-punch-due><CalendarDays /><span>By {due === 'Today' || due === 'Tomorrow' ? due.toLowerCase() : due}</span></button>} />
      </FormDetails>}
    </Modal>
  )
}
