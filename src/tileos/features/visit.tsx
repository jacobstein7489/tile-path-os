/* (Dec 9) At the job: a visit, by hand, the easy way — nothing guessed from the video.
 *   On top, its video: recorded right here, kept with the project under today (its Photos), as many as you like.
 *   Then every room, and where it is — Prep · Install · Grout · Done — one tap each (every wall and floor in it moves
 *   with it; a stopped one stays stopped). What the crews' daily updates said is where it starts.
 *   And on any room, an issue: waiting for a piece (on whoever orders it, red until it's sorted), a fix (on the project's
 *   touch-ups: the installer's crew fixes it, the site manager checks it), or anything else (on your Today) — a few
 *   words, a photo if you like. A room's open ones show under it; tap one to open it.
 *   Anything done here (a video, a room, an issue) ticks it off on Visit the jobs — no Done to press: close it and go.
 *   (Dec 9, 19:44) Send the update: an email to the job's people — the video (a link to the visit's page), where every
 *   room is, what it's waiting for. Who gets it: the project's people with an email, ticked (the bills' left off). */
import * as React from 'react'
import { Video, Images, PackageSearch, Wrench, TriangleAlert, MapPinned, Send, Check, ListChecks } from 'lucide-react'
import { useStore, meOf, newTask, addHist, NOW, type Store } from '@/tileos/store'
import { Modal } from '@/tileos/components/ui/overlay'
import { Button, TextArea } from '@/tileos/components/ui/core'
import { cn } from '@/tileos/lib/utils'
import { TODAY, isoFromLabel } from '@/tileos/lib/today'
import { keepFiles, isVideoFile } from '@/tileos/lib/files'
import { PEOPLE, type PersonKey, type Role } from '@/tileos/data/model'
import type { Room } from '@/tileos/data/jobs'
import { ROOM_STAGES, roomStage, setRoomStage } from './progress'
import { companySteps, realOwner } from './steps'
import { tickVisit, wentToday, crewLine } from './rounds'
import { ListHead, WinTile } from './winhead'
import { canFill, readKept, useReading } from './job/filmit'
import { FormHead, FormRow, PhotoButton } from './formkit'
import { openTouchList, putTouchups } from './punch'
import { installerOf } from './upcoming'
import { visitPeople, mailVisit } from './mailout'
import { showPop } from '@/tileos/lib/pop'

/* ---------------- an issue on a room ---------------- */
export type IssueKind = 'piece' | 'fix' | 'other'
const ISSUES: { k: IssueKind; label: string; icon: React.ElementType }[] = [
  { k: 'piece', label: 'Waiting for a piece', icon: PackageSearch },
  { k: 'fix', label: 'Needs a fix', icon: Wrench },
  { k: 'other', label: 'Something else', icon: TriangleAlert },
]
/** whose Today a piece goes on: whoever orders the tile — else yours (anything else is yours: hand it on from there) */
export function issueDesk(s: Pick<Store, 'rules' | 'team' | 'role'>, k: IssueKind): PersonKey {
  const me = meOf(s.role)
  if (k !== 'piece') return me
  const p = companySteps(s).find((d) => d.key === 'order')?.owner
  return p && p !== 'matBy' && PEOPLE[p as PersonKey] ? realOwner(s, p as PersonKey) : me
}
/** a fix: who does it (the touch-ups list that's open, else the project's installer) — nobody yet: you pick */
function fixCrew(s: Store, jobId: string): { crew?: PersonKey; onList: boolean } {
  const list = openTouchList(s, jobId)
  if (list) return { crew: s.punch.find((p) => p.taskId === list.id && p.status !== 'verified' && p.owner)?.owner, onList: true }
  const job = s.jobs[jobId]
  const c = (job ? installerOf(s, job) || job.crew : undefined) as PersonKey | undefined
  return { crew: c && PEOPLE[c] ? c : undefined, onList: false }
}
/** where an issue goes, in a few words (under it once it's picked, and in the pop-up) */
function goesTo(s: Store, jobId: string, k: IssueKind): string {
  const me = meOf(s.role)
  if (k === 'fix') {
    const { crew, onList } = fixCrew(s, jobId)
    return onList ? 'On the project’s touch-ups list' : crew && PEOPLE[crew]?.crew ? `On the touch-ups: ${PEOPLE[crew].short}’s crew fixes it` : 'On the touch-ups: you pick who fixes it'
  }
  const desk = issueDesk(s, k)
  return `On ${desk === me ? 'your' : `${PEOPLE[desk]?.short}’s`} Today, red until it’s sorted`
}
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1)
/** been there: anything done on a visit ticks it off (in the same change — one Undo) */
const been = (jobId: string) => (st: Store) => { const j = st.jobs[jobId]; if (j && !wentToday(j)) tickVisit(st, jobId, false) }

/** log it: a fix on the project's touch-ups, anything else a red to-do for today — the room in its words, the photos kept
 *  with the project (with the room) */
export function logIssue(jobId: string, room: string, k: IssueKind, note: string, photos: File[] = []) {
  const s = useStore.getState()
  if (!s.jobs[jobId]) return
  const me = meOf(s.role)
  const words = note.trim().replace(/\s+/g, ' ')
  const shots = photos.length ? ` · ${photos.length} ${photos.length === 1 ? 'photo' : 'photos'}` : ''
  const said = goesTo(s, jobId, k)
  if (k === 'fix') {
    const id = `pu${Date.now()}0`
    s.commit((st) => { putTouchups(st, jobId, [{ where: room, text: cap(words || 'See the photo') }], [id]); been(jobId)(st) }, 'Issue logged', { sub: `${said}.` })
    /* the photos go with the touch-up itself (its window shows them) */
    if (photos.length) void keepFiles(jobId, photos, 'photo', { from: 'Touch-up', quiet: true, room }).then(({ recs }) => {
      if (recs.length) useStore.getState().commit((st) => { const x = st.punch.find((p) => p.id === id); if (x) x.media = [...(x.media || []), ...recs.map((r) => r.id)] })
    })
    return
  }
  const owner = issueDesk(s, k)
  const role = s.team.find((m) => m.key === owner)?.role as Role | undefined
  const title = k === 'piece' ? `Waiting for ${words.replace(/^waiting\s+(for|on)\s+/i, '') || 'a piece'}` : cap(words)
  s.commit((st) => {
    newTask(st, { jobId, title, detail: k === 'piece' ? 'Find it, order it, and say when it comes' : undefined, where: room, type: k === 'piece' ? 'Materials' : 'Field', owner, for: role ? [role] : [s.role], watch: owner === me ? [] : [s.role], state: 'now', due: 'Today', tone: 'bad', log: [{ date: NOW, who: me, text: `From the site visit${shots}` }] })
    addHist(st, jobId, { who: me, kind: k === 'piece' ? 'material' : 'question', title: `Issue · ${room}: ${title}`, detail: owner === me ? undefined : `On ${PEOPLE[owner]?.short}’s Today` })
    been(jobId)(st)
  }, 'Issue logged', { sub: `${said}.` })
  if (photos.length) void keepFiles(jobId, photos, 'photo', { from: 'Site visit', quiet: true, room })
}

/** a room's issues still open: the red to-dos said of it, and its touch-ups not fixed yet — each opens its own window */
function openIn(s: Store, jobId: string, room: string): { key: string; words: string; open: () => void }[] {
  const of = (w?: string) => !!w && (w === room || w.startsWith(`${room} · `))
  return [
    ...s.tasks.filter((t) => t.jobId === jobId && t.state !== 'done' && t.tone === 'bad' && of(t.where)).map((t) => ({ key: t.id, words: t.title, open: () => s.open({ t: 'task', id: t.id }) })),
    ...s.punch.filter((p) => p.jobId === jobId && p.status === 'open' && of(p.where)).map((p) => ({ key: p.id, words: `To fix: ${p.text.charAt(0).toLowerCase()}${p.text.slice(1)}`, open: () => s.open({ t: 'touchups', jobId }) })),
  ]
}

/* ---------------- the window ---------------- */
export function VisitModal({ jobId, level }: { jobId: string; level: number }) {
  const s = useStore()
  const job = s.jobs[jobId]
  const reading = useReading(jobId)
  const [asked, setAsked] = React.useState(false)
  if (!job) return null
  const rooms = (s.rooms[jobId] || []).filter((r) => r.surfaces.length)
  /* (Dec 27) its video is in: what he said in it fills in today's update — the next thing to do, so it's the blue one */
  const last = [...s.files].reverse().find((f) => f.jobId === jobId && isVideoFile(f) && isoFromLabel(f.at) === TODAY)
  const sent = (s.diary[jobId] || []).some((e) => (isoFromLabel(e.date) || '') === TODAY)
  const fill = !!last && !sent && canFill(s, jobId)
  const videos = s.files.filter((f) => f.jobId === jobId && isVideoFile(f) && isoFromLabel(f.at) === TODAY).length
  /* one just recorded can still be on its way up from the phone: the visit says it has its video */
  const filmed = videos > 0 || (wentToday(job) && !!job.visit?.video)
  const where = [job.address, crewLine(s, job)].filter(Boolean).join(' · ')
  return (
    <Modal
      level={level}
      size="md"
      onClose={s.close}
      title={`Visit · ${job.name}`}
      header={<ListHead kind={{ icon: <MapPinned />, label: 'Site visit' }} title={job.name} sub={where || undefined} attrs={{ 'data-visit-head': jobId }}
        /* the video first (blue) — then the ones kept, under today, in its Photos */
        actions={<>
          {fill && <WinTile main icon={<ListChecks />} onClick={() => { setAsked(true); void readKept(jobId, TODAY, last!) }} data-visit-fill={reading?.step || 'go'}>{reading?.step ? (reading.step === 'hear' ? 'Listening to it' : 'Filling it in') : 'Fill in the update'}</WinTile>}
          <WinTile main={!fill} icon={<Video />} onClick={() => s.open({ t: 'video', jobId })} data-visit-record>{filmed ? 'Another video' : 'Record a video'}</WinTile>
          {/* (three at most: the update first, then it's sent on) */}
          {!fill && <WinTile icon={<Send />} onClick={() => s.open({ t: 'visitsend', jobId })} data-visit-send-open>{job.visitSent?.day === TODAY ? `Sent to ${job.visitSent.n}` : 'Send the update'}</WinTile>}
          <WinTile icon={<Images />} onClick={() => s.open({ t: 'job', id: jobId, tab: 'photos' })} data-visit-videos={videos}>{videos ? `${videos} ${videos === 1 ? 'video' : 'videos'} today` : filmed ? 'Video saved' : 'Videos'}</WinTile>
        </>} />}
    >
      {asked && reading?.why && <p className="mb-3 px-1 text-[0.9375rem] leading-snug text-ink-2" data-visit-fill-why>{reading.why}. Tap each room where it’s up to.</p>}
      {rooms.length ? (
        <div className="overflow-hidden rounded-[1.125rem] bg-pure shadow-[0_1px_2px_rgba(35,30,20,.05),0_0_0_1px_rgba(35,30,20,.045)]" data-visit-rooms={jobId}>
          {rooms.map((r, i) => <RoomLine key={r.name} jobId={jobId} r={r} first={i === 0} issues={openIn(s, jobId, r.name)} />)}
        </div>
      ) : (
        <div className="rounded-[1.125rem] bg-pure px-5 py-5 text-[0.9375rem] leading-snug text-muted shadow-[0_1px_2px_rgba(35,30,20,.05),0_0_0_1px_rgba(35,30,20,.045)] max-sm:px-4" data-visit-norooms>
          No rooms on it yet. They come from its estimate in QuickBooks.
          <button type="button" onClick={() => s.open({ t: 'job', id: jobId, tab: 'scope' })} className="mt-1 block font-semibold text-brand-700" data-visit-scope>Its scope of work</button>
        </div>
      )}
    </Modal>
  )
}

/** a room: its name and Issue, the four words for where it is (the one it's at, white), and its open issues under them */
function RoomLine({ jobId, r, first, issues }: { jobId: string; r: Room; first: boolean; issues: { key: string; words: string; open: () => void }[] }) {
  const s = useStore()
  const now = roomStage(r)
  return (
    <div className={cn('px-5 pb-3.5 pt-2.5 max-sm:px-4', !first && 'border-t border-line-2')} data-visit-room={r.name} data-stage={now}>
      <div className="flex min-h-9 items-center gap-3">
        <span className="min-w-0 flex-1 break-words text-[0.9375rem] font-semibold text-ink">{r.name}</span>
        <button type="button" onClick={() => s.open({ t: 'issue', jobId, room: r.name })} className="-mr-2.5 inline-flex h-9 shrink-0 items-center rounded-full px-2.5 text-[0.875rem] font-semibold text-brand-700 transition hover:bg-brand-50" data-visit-issue={r.name}>Issue</button>
      </div>
      <div role="radiogroup" aria-label={`${r.name}: where it is`} className="mt-1 grid grid-cols-4 gap-1 rounded-[0.75rem] bg-wash-2 p-1" data-visit-stages>
        {ROOM_STAGES.map((st) => {
          const on = now === st.k
          return (
            <button key={st.k} type="button" role="radio" aria-checked={on} title={st.hint} onClick={() => { if (!on) setRoomStage(jobId, r.name, st.k, { also: been(jobId), quiet: true }) }}
              className={cn('h-9 rounded-[0.5625rem] text-[0.875rem] font-semibold transition max-sm:h-10 max-sm:text-[0.9375rem]', on ? cn('bg-pure shadow-[0_1px_2px_rgba(35,34,30,.12)]', st.k === 'done' ? 'text-ok-700' : 'text-ink') : 'text-muted hover:text-ink')}
              data-visit-stage={st.k}>{st.label}</button>
          )
        })}
      </div>
      {issues.map((x) => (
        <button key={x.key} type="button" onClick={x.open} className="mt-2.5 flex w-full min-w-0 items-start gap-2.5 text-left text-[0.875rem] leading-snug text-ink-2 hover:text-ink" data-visit-open-issue={x.key}>
          <span className="mt-[0.375rem] h-[0.4375rem] w-[0.4375rem] shrink-0 rounded-full bg-bad-500" aria-hidden />
          <span className="min-w-0 flex-1 break-words">{x.words}</span>
        </button>
      ))}
    </div>
  )
}

/** an issue on one room — the same form as Log a problem: what's wrong (one tap), a few words, a photo, Log it */
export function IssueModal({ jobId, room, level }: { jobId: string; room: string; level: number }) {
  const s = useStore()
  const job = s.jobs[jobId]
  const [kind, setKind] = React.useState<IssueKind | ''>('')
  const [note, setNote] = React.useState('')
  const [photos, setPhotos] = React.useState<File[]>([])
  const ok = !!job && !!kind && (kind === 'piece' || !!note.trim() || photos.length > 0)
  const save = () => { if (!ok || !kind) return; logIssue(jobId, room, kind, note, photos); s.close() }
  return (
    <Modal
      level={level}
      size="md"
      onClose={s.close}
      title={`Issue · ${room}`}
      header={<FormHead k="problem" kicker={job ? `${job.name} · ${room}` : room} title="Issue" />}
      bodyClass="px-6 py-5 max-sm:px-4"
      footer={<>
        <PhotoButton photos={photos} onAdd={(l) => setPhotos((p) => [...p, ...l])} />
        <div className="ml-auto" aria-hidden />
        <Button variant="primary" disabled={!ok} onClick={save} data-issue-log>Log it</Button>
      </>}
    >
      <FormRow label="What’s wrong?">
        {/* a list, one line each — picked, only that one stays, with where it goes (Change brings the others back) */}
        <div className="grid gap-px overflow-hidden rounded-xl border border-line bg-line-2" data-issue-kinds>
          {ISSUES.filter((x) => !kind || kind === x.k).map((x) => {
            const on = kind === x.k
            return (
              <button key={x.k} type="button" onClick={() => setKind(on ? '' : x.k)} aria-pressed={on} data-issue-kind={x.k}
                className="flex min-h-12 min-w-0 items-center gap-3 bg-pure px-3.5 py-2 text-left transition hover:bg-wash active:bg-wash-2">
                <x.icon className="h-[1.125rem] w-[1.125rem] shrink-0 text-bad-600" />
                <span className="min-w-0 flex-1 leading-tight"><span className="block text-[0.9375rem] font-medium text-ink">{x.label}</span>{on && <span className="block text-[0.8125rem] text-muted" data-issue-goes>{goesTo(s, jobId, x.k)}</span>}</span>
                {on && <span className="shrink-0 text-[0.875rem] font-semibold text-brand-700">Change</span>}
              </button>
            )
          })}
        </div>
      </FormRow>
      {kind && (
        <FormRow label={kind === 'piece' ? 'Which piece' : kind === 'fix' ? 'What to fix' : 'What’s wrong'}>
          <TextArea aria-label="A few words" value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="min-h-[3.75rem] max-sm:text-[1rem]" data-issue-note
            placeholder={kind === 'piece' ? 'e.g. the niche shelf' : kind === 'fix' ? 'e.g. 2 hollow tiles by the tub' : 'Say it in a few words'} />
        </FormRow>
      )}
    </Modal>
  )
}

/** (Dec 9, 19:44) the update to the job's people: who gets it (ticked: the project's people with an email), Send */
export function VisitSendModal({ jobId, level }: { jobId: string; level: number }) {
  const s = useStore()
  const job = s.jobs[jobId]
  const [people] = React.useState(() => visitPeople(s, jobId))
  const [on, setOn] = React.useState<Record<string, boolean>>(() => Object.fromEntries(people.map((p) => [p.email, p.on])))
  const [busy, setBusy] = React.useState(false)
  const [why, setWhy] = React.useState('')
  const to = people.filter((p) => on[p.email]).map((p) => p.email)
  const waiting = s.tasks.some((t) => t.jobId === jobId && t.state !== 'done' && t.tone === 'bad' && /^Waiting for /i.test(t.title))
  const send = async () => {
    if (!to.length || busy) return
    setBusy(true); setWhy('')
    const r = await mailVisit(jobId, to)
    setBusy(false)
    if (r.ok) s.close(); else setWhy(r.why)
  }
  return (
    <Modal
      level={level}
      size="md"
      onClose={s.close}
      title="Send the update"
      header={<FormHead k="visitsend" kicker={job?.name} title="Send the update" />}
      bodyClass="px-6 py-5 max-sm:px-4"
      footer={<>
        <div className="ml-auto" aria-hidden />
        <Button variant="primary" icon={<Send />} disabled={!to.length || busy} onClick={() => void send()} data-visit-send>{busy ? 'Sending…' : to.length ? `Send to ${to.length}` : 'Send'}</Button>
      </>}
    >
      <FormRow label="Who gets it">
        {people.length ? (
          <div className="grid gap-px overflow-hidden rounded-xl border border-line bg-line-2" data-visit-people>
            {people.map((p) => {
              const ticked = !!on[p.email]
              return (
                <button key={p.email} type="button" role="checkbox" aria-checked={ticked} onClick={() => setOn((x) => ({ ...x, [p.email]: !ticked }))}
                  className="flex min-h-12 min-w-0 items-center gap-3 bg-pure px-3.5 py-2 text-left transition hover:bg-wash" data-visit-person={p.email}>
                  <span className={cn('inline-flex h-[1.375rem] w-[1.375rem] shrink-0 items-center justify-center rounded-full border transition', ticked ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-pure')} aria-hidden>{ticked && <Check className="h-3.5 w-3.5" strokeWidth={3} />}</span>
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block truncate text-[0.9375rem] font-medium text-ink">{p.name}{p.role ? <span className="font-normal text-muted"> · {p.role}</span> : null}</span>
                    <span className="block truncate text-[0.8125rem] text-muted">{p.email}</span>
                  </span>
                </button>
              )
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-line px-4 py-3 text-[0.9375rem] leading-snug text-muted" data-visit-nopeople>
            No one on this job has an email yet.
            <button type="button" onClick={() => s.open({ t: 'job', id: jobId, tab: 'people' })} className="mt-1 block font-semibold text-brand-700">Add them on the project</button>
          </div>
        )}
      </FormRow>
      <FormRow label="What it says">
        <p className="text-[0.9375rem] leading-snug text-ink-2" data-visit-says>The video, and where every room is{waiting ? ', and what it’s waiting for' : ''}. From you, with your phone number.</p>
      </FormRow>
      {why && <p className="mt-3 text-[0.9375rem] font-medium text-bad-600" data-visit-send-why>{why}</p>}
    </Modal>
  )
}

/** (Dec 9, 21:39) the end of the day: every job visited today whose update hasn't gone, each to its own people (the
 *  ones ticked on its own Send the update) — one tap. A job with no one to send to says so */
export function VisitSendAllModal({ level }: { level: number }) {
  const s = useStore()
  const [list] = React.useState(() => Object.values(s.jobs)
    .filter((j) => j.visit?.day === TODAY && j.visitSent?.day !== TODAY)
    .map((j) => ({ id: j.id, name: j.name, to: visitPeople(s, j.id).filter((p) => p.on).map((p) => p.email) })))
  const [on, setOn] = React.useState<Record<string, boolean>>(() => Object.fromEntries(list.map((x) => [x.id, x.to.length > 0])))
  const [at, setAt] = React.useState(-1)
  const [why, setWhy] = React.useState<Record<string, string>>({})
  const pick = list.filter((x) => on[x.id] && x.to.length)
  const send = async () => {
    if (at >= 0 || !pick.length) return
    let n = 0
    const bad: Record<string, string> = {}
    for (let i = 0; i < pick.length; i++) {
      setAt(i)
      const r = await mailVisit(pick[i].id, pick[i].to, { quiet: true })
      if (r.ok) n++; else bad[pick[i].id] = r.why
    }
    setAt(-1)
    setWhy(bad)
    if (!Object.keys(bad).length) { s.close(); showPop({ title: `Sent ${n} ${n === 1 ? 'update' : 'updates'}`, sub: 'Each to its own job’s people, with the link to its video.', tone: 'done' }) }
  }
  return (
    <Modal
      level={level}
      size="md"
      onClose={s.close}
      title="Send the updates"
      header={<FormHead k="visitsend" kicker="Today’s visits" title="Send the updates" />}
      bodyClass="px-6 py-5 max-sm:px-4"
      footer={<>
        <div className="ml-auto" aria-hidden />
        <Button variant="primary" icon={<Send />} disabled={!pick.length || at >= 0} onClick={() => void send()} data-visit-send-all>{at >= 0 ? `Sending ${at + 1} of ${pick.length}…` : pick.length ? `Send ${pick.length}` : 'Send'}</Button>
      </>}
    >
      <FormRow label="Each to its own people">
        {list.length ? (
          <div className="grid gap-px overflow-hidden rounded-xl border border-line bg-line-2" data-visit-send-jobs>
            {list.map((x) => {
              const can = x.to.length > 0
              const ticked = can && !!on[x.id]
              return (
                <button key={x.id} type="button" role="checkbox" aria-checked={ticked} disabled={!can} onClick={() => setOn((o) => ({ ...o, [x.id]: !ticked }))}
                  className="flex min-h-12 min-w-0 items-center gap-3 bg-pure px-3.5 py-2 text-left transition enabled:hover:bg-wash" data-visit-send-job={x.id}>
                  <span className={cn('inline-flex h-[1.375rem] w-[1.375rem] shrink-0 items-center justify-center rounded-full border transition', ticked ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-pure')} aria-hidden>{ticked && <Check className="h-3.5 w-3.5" strokeWidth={3} />}</span>
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block truncate text-[0.9375rem] font-medium text-ink">{x.name}</span>
                    <span className={cn('block truncate text-[0.8125rem]', why[x.id] ? 'text-bad-600' : 'text-muted')}>{why[x.id] || (can ? `To ${x.to.length} ${x.to.length === 1 ? 'person' : 'people'}` : 'No one on it has an email')}</span>
                  </span>
                </button>
              )
            })}
          </div>
        ) : <p className="text-[0.9375rem] text-muted">Every visit’s update went out.</p>}
      </FormRow>
    </Modal>
  )
}
