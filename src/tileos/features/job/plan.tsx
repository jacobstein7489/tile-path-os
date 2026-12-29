/* The project at a glance, read the same way on every project:
 *   the path on top — every part of the project in order (the paperwork, the design meeting, the site, the installer,
 *     the deliveries, then installing, touch-ups, billed and closed), drawn like an estimate's: done, going on, a
 *     problem; who has it now and how many of its steps are done. Click a part and only that part's steps open.
 *   To do — everything open on the project, in four groups (your turn, others, waiting, coming up), every row on the
 *     same grid: what · who · when · one button.
 *   At a glance — the five facts, each in the same shape. Scope of work — the rooms.
 * Plus the project's estimate, and changing the project's own details. */
import * as React from 'react'
import { Check, Building2, Plus, Paperclip, MessageCircle, Truck, Palette } from 'lucide-react'
import { useStore, meOf, historyOf, addHist, type Store } from '@/tileos/store'
import { designerOf, NO_DESIGNER, sellsTile } from '@/tileos/data/directory'
import { Button, TextInput } from '@/tileos/components/ui/core'
import { Modal } from '@/tileos/components/ui/overlay'
import { SearchSelect } from '@/tileos/components/ui/select'
import { PEOPLE, type Job, type PersonKey } from '@/tileos/data/model'
import { CUSTOMERS, filesFor } from '@/tileos/data/jobs'
import { timeLabel } from '@/tileos/data/calendar'
import { TODAY, NOW, labelFromIso, isoFromLabel, md } from '@/tileos/lib/today'
import { isGettingReady, stepsFor, realOwner, SITE_CHECKS, type StepView } from '../steps'
import { touchNext } from '../touchnext'
import { openStep, todoOf } from '../stepwin'
import { matBy } from '../flows'
import { projectStatus } from '../statuses'
import { tileStoreOf } from '../tiles'
import { todoLines, type NowState } from './todo'
import { Section, Empty } from './kit'
import { useSaveStatus } from '@/tileos/lib/save'
import { unreadOf } from '../messages'
import { AddressInput } from '@/tileos/components/ui/address'
import { placeText, type Pin } from '@/lib/mappin'
import { putPlace, fixPin, hasSpot } from '../pin'
import { CatchUpForm, Line as CatchLine, draftOf, save as saveCatchUp, type Draft as CatchDraft } from '../catchup'
type SetTab = (t: any) => void

/** the one thing to press: my next step on this project — or, if it's someone else's turn, whose and what */
export function nextOn(s: Store, job: Job): { v: StepView; mine: boolean } | null {
  if (!isGettingReady(job)) return null
  const me = meOf(s.role)
  const open = stepsFor(s, job).filter((v) => v.state === 'now' || v.state === 'bad')
  const rank = (v: StepView) => (v.owner === me ? 0 : 2) + (v.state === 'bad' ? 0 : 1)
  const v = [...open].sort((a, b) => rank(a) - rank(b))[0]
  return v ? { v, mine: v.owner === me } : null
}

/* ================= To do ================= */
type Mark = { kind: 'step'; state: StepView['state'] } | { kind: 'item'; status: NowState } | { kind: 'task'; waiting: boolean } | { kind: 'meet' }
type GroupKey = 'mine' | 'others' | 'wait' | 'coming'
export type TodoRow = { key: string; group: GroupKey; mark: Mark; title: string; note?: string; noteTone?: 'bad' | 'warn' | 'ok'; who?: PersonKey; people?: PersonKey[]; when: string; late?: boolean; run?: () => void }
const dueWords = (iso?: string): { when: string; late: boolean } => (!iso ? { when: '', late: false } : iso < TODAY ? { when: `Late · ${md(iso)}`, late: true } : { when: labelFromIso(iso), late: false })
/** a meeting the design-meeting or show-the-installer step already stands for — it's that step's row, not its own */
const stepMeeting = (e: { title: string; kind?: string; with?: string }) => /design/i.test(e.title) || (e.kind === 'walkthrough' && /installer|crew/i.test(`${e.title} ${e.with || ''}`))

/** everything open on a project, as rows on one grid — any stage */
export function todoRows(s: Store, job: Job, setTab: SetTab): TodoRow[] {
  const me = meOf(s.role)
  const ready = isGettingReady(job)
  const rows: TodoRow[] = []
  const turn = (who: PersonKey | undefined, bad: boolean, waiting: boolean): GroupKey => (waiting ? 'wait' : who === me ? 'mine' : 'others')
  /* the checklist steps that are someone's turn, or waiting */
  const steps = ready ? stepsFor(s, job) : []
  steps.filter((v) => v.state === 'now' || v.state === 'bad' || v.state === 'wait').forEach((v) => {
    const w = v.state === 'wait' ? { when: v.due ? labelFromIso(v.due) : '', late: false } : dueWords(v.due)
    /* the site check with something not ready on site: each thing is its own line — "Water on site · not on yet" */
    const notReady = v.key === 'heights' && v.state === 'bad' ? Object.entries(s.stepRecs[job.id]?.heights?.checks || {}).filter(([, c]) => !c.ok) : []
    if (notReady.length) {
      notReady.forEach(([k, c]) => rows.push({ key: 's:heights:' + k, group: turn(v.owner, true, false), mark: { kind: 'step', state: 'bad' }, title: SITE_CHECKS.find((x) => x.k === k)?.label || k, note: c.note ? `Not ready · ${c.note}` : 'Not ready yet', noteTone: 'bad', who: v.owner, when: w.when, late: w.late, run: () => openStep(job.id, v.key) }))
      return
    }
    rows.push({ key: 's:' + v.key, group: turn(v.owner, v.state === 'bad', v.state === 'wait'), mark: { kind: 'step', state: v.state }, title: todoOf(v), note: v.note, noteTone: v.state === 'bad' ? 'bad' : v.state === 'wait' ? 'warn' : undefined, who: v.owner, when: w.when, late: w.late, run: () => openStep(job.id, v.key) })
  })
  /* what this stage needs that isn't a step (the install, touch-ups, closing out), the tasks, the meetings —
   * each with the person whose part it is: the site manager has the site, whoever orders has the materials, the
   * books have the bills, the admin books the return visit */
  const { lines } = todoLines(s, job, setTab, ready)
  const stepTasks = new Set(steps.map((v) => v.taskId).filter(Boolean))
  const holder = (r: string) => s.team.find((m) => m.role === r && m.status !== 'off')?.key as PersonKey | undefined
  const site = holder('site')
  const bills = new Set(s.money.filter((m) => m.jobId === job.id).map((m) => m.id))
  const ownerOfItem = (key: string): PersonKey | undefined => {
    const k = key === 'daily' || key === 'punch' || key.startsWith('held:') ? site : key.startsWith('sh:') ? matBy(s) : key === 'ret' ? holder('owner') : bills.has(key) ? holder('accounting') || holder('owner') : undefined
    return k ? realOwner(s, k) : undefined
  }
  /* the touch-ups: one line for the whole list (it opens the list — every touch-up its own line) */
  const pun = s.punch.filter((p) => p.jobId === job.id && p.status !== 'verified')
  if (pun.length) {
    const doing = pun.filter((p) => p.status !== 'verify')
    const listTask = s.tasks.find((t) => t.jobId === job.id && t.action?.kind === 'tab:touchups' && t.state !== 'done')
    const who = realOwner(s, (doing.length ? doing[0].owner : listTask?.owner || site || 'ys') as PersonKey)
    const waits = doing.filter((p) => /^waiting/i.test(p.note || '')).length
    const iso = isoFromLabel(listTask?.due)
    const w = iso ? dueWords(iso) : { when: '', late: false }
    /* (Dec 1) the same line as on Today — its next step in its own words ("Book the return visit · 2 touch-ups") — and
       the same window when it's tapped (the list's own to-do: its touch-ups, Add a touch-up, its next step) */
    const tn = touchNext(s, job)
    const win = tn?.task || listTask
    rows.push({
      key: 'touchups', group: turn(tn?.who ? realOwner(s, tn.who) : who, false, false), mark: { kind: 'task', waiting: false },
      title: tn?.what || `${doing.length || pun.length} touch-ups`,
      note: waits ? `${waits} waiting` : undefined,
      who: tn?.who ? realOwner(s, tn.who) : who, when: tn?.when || w.when, late: tn?.late ?? w.late,
      run: () => (win ? s.open({ t: 'task', id: win.id }) : s.open({ t: 'touchups', jobId: job.id })),
    })
  }
  lines.forEach((l) => {
    if (l.it?.key === 'punch' || l.task?.action?.kind === 'tab:touchups') return
    if (l.it) {
      const it = l.it
      const who = l.owner ? realOwner(s, l.owner.owner) : ownerOfItem(it.key)
      rows.push({ key: 'i:' + it.key, group: turn(who, it.status === 'bad', it.status === 'wait'), mark: { kind: 'item', status: it.status }, title: it.title, note: it.note, noteTone: it.status === 'bad' ? 'bad' : undefined, who, when: '', run: it.action?.run })
    } else if (l.task) {
      const t = l.task
      if (stepTasks.has(t.id) || (ready && t.step)) return
      const waiting = t.state === 'waiting'
      const iso = isoFromLabel(waiting ? t.followUp : t.due)
      const w = waiting ? { when: t.followUp ? (iso ? labelFromIso(iso) : t.followUp) : '', late: false } : iso ? dueWords(iso) : { when: t.due || '', late: false }
      const who = realOwner(s, t.owner)
      const problem = t.tone === 'bad'
      const note = waiting ? `${t.waitingOn ? `Waiting on ${t.waitingOn}` : 'Waiting'}${t.followUp ? ` · back ${t.followUp}` : ''}` : problem ? t.detail || t.where || undefined : t.where || undefined
      /* (Dec 1) told someone to do it, or it's being fixed: the line asks what's asked when it comes back */
      rows.push({ key: 't:' + t.id, group: turn(who, problem, waiting), mark: problem ? { kind: 'item', status: 'bad' } : { kind: 'task', waiting }, title: waiting && t.check ? t.check : t.title, note, noteTone: problem ? 'bad' : waiting ? 'warn' : undefined, who, when: w.when, late: w.late, run: () => s.open({ t: 'task', id: t.id }) })
    } else if (l.ev) {
      const e = l.ev
      if (ready && stepMeeting(e)) return
      rows.push({ key: 'e:' + e.id, group: 'coming', mark: { kind: 'meet' }, title: e.title, note: e.with ? `With ${e.with}` : undefined, who: e.people[0], people: e.people, when: `${labelFromIso(e.date)} · ${timeLabel(e.start)}`, run: () => s.open({ t: 'event', id: e.id }) })
    }
  })
  const rank = (r: TodoRow) => (r.mark.kind === 'step' && r.mark.state === 'bad') || (r.mark.kind === 'item' && r.mark.status === 'bad') ? 0 : r.late ? 1 : 2
  return rows.sort((a, b) => rank(a) - rank(b))
}

/** + Add — the few things you put on a project: what's needed on site, a problem, touch-ups, a note, a task, a meeting.
 *  (A question just for this project is added right in its part — "Add a question" — not in a window on top.) */
export function AddToProject({ job }: { job: Job }) {
  const s = useStore()
  if (['accounting', 'client', 'crew'].includes(s.role)) return null
  /* the same window as + New, already for this project — one way to add anything, everywhere */
  return <Button size="sm" icon={<Plus />} aria-label="Add to this project" onClick={() => s.open({ t: 'new', jobId: job.id })} className="max-sm:h-9 max-sm:w-9 max-sm:rounded-full max-sm:border-transparent max-sm:bg-wash-2 max-sm:px-0 max-sm:px-0 max-sm:shadow-none md:h-9 md:rounded-full md:px-3.5" data-project-add><span className="max-sm:hidden">Add</span></Button>
}

/** Latest — what happened on the job lately, newest first: deliveries, daily updates, meetings, decisions, problems.
 *  Everything that ever happened, the files and the messages are one tap away. */
export function Latest({ job }: { job: Job }) {
  const s = useStore()
  const save = useSaveStatus()
  const all = historyOf(s, job.id)
  const list = all.slice(0, 6)
  const files = s.files.filter((f) => f.jobId === job.id).length + (save.mode === 'sample' && save.where !== 'cloud' ? filesFor(job.id).length : 0)
  const unread = unreadOf(s, job.id)
  return (
    <Section title="Latest" action={all.length > list.length ? <button onClick={() => s.open({ t: 'history', jobId: job.id })} className="text-[0.8125rem] font-semibold text-brand-700 hover:underline">All {all.length}</button> : undefined}>
      {list.map((h, i) => (
        <button key={i} onClick={() => s.open({ t: 'activity', entry: h, jobId: job.id })} className="flex w-full items-start gap-3 border-t border-line-2 px-5 py-2.5 text-left transition-colors first:border-t-0 row-hover max-sm:px-4">
          <span className="w-12 shrink-0 pt-px text-[0.75rem] font-medium tnum text-muted">{h.date === NOW ? 'Today' : h.date}</span>
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 block text-[0.84375rem] leading-snug text-ink">{h.title}</span>
            <span className="block truncate text-[0.75rem] text-muted">{[PEOPLE[h.who]?.short, h.detail].filter(Boolean).join(' · ')}</span>
          </span>
        </button>
      ))}
      {!list.length && <Empty className="py-6">Nothing yet. It fills in as things happen.</Empty>}
      <div className="flex flex-wrap items-center gap-1 border-t border-line-2 px-3 py-1.5">
        <FootLink icon={<Paperclip />} onClick={() => s.open({ t: 'files', jobId: job.id })}>Files and photos{files ? ` · ${files}` : ''}</FootLink>
        <FootLink icon={<MessageCircle />} onClick={() => s.open({ t: 'chat', jobId: job.id })}>Messages{unread ? ` · ${unread} new` : ''}</FootLink>
      </div>
    </Section>
  )
}
const FootLink = ({ icon, onClick, children }: { icon: React.ReactNode; onClick: () => void; children: React.ReactNode }) => (
  <button onClick={onClick} className="inline-flex h-9 items-center gap-2 rounded-lg px-2.5 text-[0.8125rem] font-semibold text-muted transition hover:bg-wash hover:text-ink [&_svg]:h-4 [&_svg]:w-4">{icon}{children}</button>
)

/* ================= the project's own details ================= */
export function EditProjectModal({ id, level }: { id: string; level: number }) {
  const s = useStore()
  const j = s.jobs[id]
  const [name, setName] = React.useState(j?.name || '')
  /* where it's up to, in the same words as the project's line */
  const whereWords = j ? projectStatus(s, j).label : ''
  const [address, setAddress] = React.useState(j ? placeText(j) : '')
  /* (Dec 15) where it is: picked from Google's (or Google's match used) */
  const [spot, setSpot] = React.useState<Pin | null>(j && hasSpot(j) ? j.pin! : null)
  const [clientId, setClientId] = React.useState(j?.clientId || '')
  const [po, setPo] = React.useState(j?.clientPO || '')
  const [contract, setContract] = React.useState(j?.contract ? String(j.contract) : '')
  /* the designer: one from Designers, none, or a new one typed in (added to Designers when this is saved) */
  const [designer, setDesigner] = React.useState(() => designerOf(s.designers, j)?.id || '')
  /* where the tile comes from: every tile PO and "Order more tile" on the job goes there (set here only: it is one of the project's details) */
  const store0 = tileStoreOf(s, id)
  const [store, setStore] = React.useState(store0)
  /* (Dec 25, Jacob: "you press on update under where it's up to. It takes you to another page. Are you kidding me?")
     where it's up to and who's on it, right in this window — no second one */
  const showWhere = !!j && ['owner', 'pm', 'office'].includes(s.role) && !['request', 'estimating', 'proposal', 'followup'].includes(j.stage)
  const [draft, setDraft] = React.useState<CatchDraft | null>(() => (showWhere && j ? draftOf(s, j) : null))
  const draft0 = React.useRef(draft ? JSON.stringify({ ...draft, clientId: '', address: '', spot: null }) : '')
  if (!j) return null
  const active = s.suppliers.filter((x) => !s.inactive.includes('supplier:' + x.name))
  const stores = Array.from(new Set([...active.filter((x) => sellsTile(x)), ...active.filter((x) => !sellsTile(x))].map((x) => x.name).concat(store ? [store] : [])))
  const clients = Object.values(s.clients)
  const ok = !!name.trim() && !!clientId
  const fresh = designer.startsWith('new:') ? designer.slice(4) : ''
  const designers = [...s.designers.map((d) => ({ key: d.id, label: d.name, hint: d.contact && d.contact !== d.name ? d.contact : undefined })), ...(fresh ? [{ key: designer, label: fresh, hint: 'New designer' }] : [])]
  const save = () => {
    const c = s.clients[clientId] || CUSTOMERS[clientId]
    /* where it's up to, when it changed: saved the way the catch-up saves it (its steps, who, the days) */
    if (draft && JSON.stringify({ ...draft, clientId: '', address: '', spot: null }) !== draft0.current) saveCatchUp(id, { ...draft, clientId, address, spot })
    s.commit((st) => {
      const x = st.jobs[id]
      if (!x) return
      /* the designer: written on the project only when it changes */
      let did = designer
      if (fresh) {
        const same = st.designers.find((d) => d.name.toLowerCase() === fresh.toLowerCase())
        did = same?.id || 'd' + Date.now().toString(36)
        if (!same) st.designers.push({ id: did, name: fresh, contact: '', phone: '', email: '', clients: [], notes: '' })
      }
      const before = designerOf(st.designers, x)
      if ((before?.id || '') !== did) {
        x.designerId = did || NO_DESIGNER
        const d = st.designers.find((y) => y.id === did)
        addHist(st, id, { who: meOf(st.role), kind: 'setup', title: d ? `Designer: ${d.name}` : 'No designer on it', detail: before ? `Was ${before.name}` : undefined })
      }
      /* the tile store: written (and said in What happened) only when it changes */
      if (store.trim() && store.trim() !== store0) {
        x.tileStore = store.trim()
        addHist(st, id, { who: meOf(st.role), kind: 'material', title: `Tile from ${store.trim()}`, detail: store0 ? `Was ${store0}` : undefined })
      }
      const was = x.name
      x.name = name.trim()
      /* (Dec 9, 22:47) an address, or a Google Maps link (new construction): the job's pin */
      putPlace(x, address, spot)
      x.clientId = clientId
      x.client = c?.name || x.client
      x.clientPO = po.trim() || undefined
      const n = Math.round(Number(contract.replace(/[^\d.]/g, '')))
      if (n > 0) x.contract = n
      ;(st.hist[id] ||= []).unshift({ date: md(TODAY), who: meOf(st.role), kind: 'setup', title: 'Project details changed', detail: was !== x.name ? `Was “${was}”` : undefined } as any)
    }, 'Saved', { close: true })
    void fixPin(id)
  }
  return (
    <Modal
      level={level}
      size="lg"
      onClose={s.close}
      title="Edit project"
      sub={j.name}
      footer={<><div className="ml-auto" aria-hidden /><Button variant="primary" icon={<Check />} disabled={!ok} onClick={save}>Save</Button></>}
    >
      <div className="flex flex-col gap-3.5">
        {/* (Dec 25) one window, one layout: each line its name on the left, its box on the right — the project, where
            it's up to and who's on it, then the rest */}
        <CatchLine label="Project name"><TextInput data-autofocus value={name} onChange={(e) => setName(e.target.value)} /></CatchLine>
        <CatchLine label="Customer">
          <SearchSelect label="Customer" value={clientId} onChange={setClientId} options={clients.map((c) => ({ key: c.id, label: c.name, hint: c.kind }))} placeholder="Pick the customer" icon={<Building2 />} width={380} search className="w-full" />
        </CatchLine>
        <CatchLine label="Address" top><AddressInput value={address} onChange={setAddress} spot={spot} onSpot={setSpot} confirm placeholder="Street, city · or a Google Maps link" data-project-address /></CatchLine>
        {draft && <div data-edit-where><CatchUpForm job={j} d={draft} set={(p2) => setDraft((x) => (x ? { ...x, ...p2 } : x))} inProject /></div>}
        {/* the designer on this job: from Designers, or a new one typed in */}
        <CatchLine label="Designer">
          <div data-edit-designer={designer || 'none'}>
            <SearchSelect label="Designer" value={designer} onChange={setDesigner} options={designers} emptyLabel="No designer" placeholder="Pick the designer" icon={<Palette />} width={380} search
              onCreate={(t) => t.trim() && setDesigner('new:' + t.trim())} createLabel={(t) => `Add “${t}” as a new designer`} addLabel="Add a new designer" />
          </div>
        </CatchLine>
        {/* the tile store: where the tile comes from */}
        <CatchLine label="Tile store">
          <div data-edit-store={store || 'none'}>
            <SearchSelect label="Tile store" value={store} onChange={setStore} options={stores.map((v) => ({ key: v, label: v }))} placeholder="Pick the store" icon={<Truck />} width={380} search
              searchPlaceholder="Type a store · e.g. Infinity Tile" onCreate={(t) => t.trim() && setStore(t.trim())} createLabel={(t) => `Use “${t}”`} addLabel="Add a new tile store" />
          </div>
        </CatchLine>
        <CatchLine label="Their PO number"><TextInput value={po} onChange={(e) => setPo(e.target.value)} placeholder="Optional" /></CatchLine>
        <CatchLine label="Contract amount"><TextInput inputMode="decimal" value={contract} onChange={(e) => setContract(e.target.value)} placeholder="From the estimate" /></CatchLine>
      </div>
    </Modal>
  )
}
