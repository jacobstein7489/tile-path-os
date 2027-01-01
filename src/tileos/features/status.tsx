/* (Dec 31, 12:23, Jacob: "He wants to take it off from in progress. So you got to give him access to adjust whether it's progress, on
 * hold, etc.") Where a job is up to, changed in one tap: the office and the site manager the same. One menu, wherever a job's status
 * is: on Projects, in the job, on the crew list, on a daily update. The words are Projects' own; on hold is picked with its reason.
 * What the status starts or stops goes with it (the daily updates, the crew list, the day's visits), it's in the job's history, and
 * whoever runs the job hears it. Undo puts it all back.
 * (Jan 1, 11:40, Jacob: "Yaakov should have access to take a project off hold or move statuses. It should be very easy for him to do so")
 * A job on hold has one button that takes it off: in the job, and first in this menu. It goes back to where it was before the hold */
import * as React from 'react'
import { Play } from 'lucide-react'
import { useStore, addHist, closeTasks, meOf, NOW, type Store } from '@/tileos/store'
import { Menu, MenuItem, MenuLabel, MenuSep } from '@/tileos/components/ui/overlay'
import { PEOPLE, PRICING_STAGES, type Job, type PersonKey, type Role, type Stage } from '@/tileos/data/model'
import { TODAY } from '@/tileos/lib/today'
import { startJob } from './flows'
import { stageStatus } from './statuses'
import { realOwner, siteOf } from './steps'
import { installerOf } from './upcoming'

export type StatusKey = 'coming' | 'progress' | 'touchups' | 'done' | 'hold'
export const STATUS_WORD: Record<StatusKey, string> = { coming: 'Getting ready', progress: 'In progress', touchups: 'Touch-ups', done: 'Completed', hold: 'On hold' }
/** why it waits: the reasons the crew list has, and no reason at all. `until` is how it reads in the menu */
export const HOLDS: { why: string; until: string }[] = [
  { why: 'Waiting for material', until: 'Waiting for material' },
  { why: 'Waiting on the GC', until: 'Waiting on the GC' },
  { why: 'Site not ready', until: 'Site not ready' },
  { why: 'Nobody there now', until: 'Until we’re back' },
]
const STAGE: Record<Exclude<StatusKey, 'hold'>, Stage> = { coming: 'setup', progress: 'installation', touchups: 'punch', done: 'complete' }
const NOT_STARTED = ['awarded', 'setup', 'verification', 'ready', 'scheduled']

/** where it is now, in Projects' words */
export function statusOf(j: Job): StatusKey {
  if (j.hold) return 'hold'
  const k = stageStatus(j)
  return k === 'setup' || k === 'ready' ? 'coming' : k
}
/** who changes it: whoever runs the job, the site manager too */
export const canSetStatus = (role: Role, j?: Job) => ['owner', 'pm', 'office', 'estimator', 'site'].includes(role) && !!j && !PRICING_STAGES.includes(j.stage) && !j.lostReason

export function setStatus(jobId: string, to: StatusKey, why?: string) {
  const s0 = useStore.getState(), j0 = s0.jobs[jobId]
  if (!j0 || (to !== 'hold' && statusOf(j0) === to) || (to === 'hold' && j0.hold?.reason === why)) return
  const was = statusOf(j0), name = j0.name || 'It', word = STATUS_WORD[to]
  const low = (x: string) => x.charAt(0).toLowerCase() + x.slice(1)
  s0.commit((s: Store) => {
    const j = s.jobs[jobId]
    if (!j) return
    const me = meOf(s.role), before = j.hold?.reason
    if (to === 'hold') {
      /* people there again on the crew list put it back on by themselves */
      j.hold = { reason: why || 'On hold', since: NOW, by: me, crew: true }
    } else {
      delete j.hold
      closeTasks(s, s.tasks.filter((t) => t.jobId === jobId && t.state !== 'done' && t.action?.kind === 'catchup').map((t) => t.id), 'Off hold')
      const now = stageStatus(j)
      if (to === 'progress' && NOT_STARTED.includes(j.stage)) {
        /* it starts: its installer on the schedule, the daily updates begin. None picked yet: it's in progress all the same */
        const crew = installerOf(s, j) || (j.crew as PersonKey | undefined)
        if (crew && PEOPLE[crew]) startJob(s, jobId, crew, TODAY)
        else j.stage = 'installation'
      } else if (to === 'coming') {
        /* not started after all: nothing says it did */
        if (now !== 'setup' && now !== 'ready') {
          j.stage = 'setup'
          const p = s.prep[jobId] as { started?: string; target?: string } | undefined
          if (p) { delete p.started; if (/^Started /.test(p.target || '')) p.target = 'TBD' }
        }
      } else if (now !== to) j.stage = STAGE[to]
    }
    j.status = to === 'hold' ? 'bad' : 'info'
    j.headline = to === 'hold' ? `On hold · ${j.hold!.reason}` : word
    const site = siteOf(s, j)
    if (to === 'progress') j.next = { text: 'Keep the daily updates going', owner: site }
    if (to === 'touchups') j.next = { text: 'Finish the touch-ups', owner: site }
    addHist(s, jobId, { who: me, kind: 'schedule', title: to === 'hold' ? `On hold · ${low(j.hold!.reason)}` : was === 'hold' && stageStatus(j) === stageStatus(j0) ? `Back on · ${low(word)}` : word, detail: was === 'hold' ? `Was on hold: ${before}` : `Was ${low(STATUS_WORD[was])}` })
    const hear = Array.from(new Set([realOwner(s, (j.pm || 'ys') as PersonKey), site])).filter((p) => p !== me && !!PEOPLE[p])
    if (hear.length) s.notices.unshift({ id: 'st' + Date.now(), jobId, text: `${PEOPLE[me]?.short || 'The office'}: ${to === 'hold' ? `on hold, ${low(j.hold!.reason)}` : `now ${low(word)}`}`, when: 'Just now', kind: 'field', unread: true, by: me, for: hear, open: { t: 'job', id: jobId } })
  }, to === 'hold' ? `${name} is on hold` : to === 'done' ? `${name} is completed` : `${name} is ${to === 'coming' ? 'back to getting ready' : to === 'touchups' ? 'at its touch-ups' : 'in progress'}`, { sub: to === 'hold' ? `${why}. It’s off the crew list and the daily updates, and back by itself when the crew list has people there.` : to === 'touchups' || to === 'done' ? 'It’s off the crew list and the daily updates.' : to === 'progress' ? 'It’s on the crew list and the daily updates.' : 'It’s off the crew list and the daily updates.' })
}

/** where a job on hold goes back to: where it was up to before */
export const underHold = (j: Job): Exclude<StatusKey, 'hold'> => { const k = stageStatus(j); return k === 'setup' || k === 'ready' ? 'coming' : k === 'hold' ? 'progress' : k }
export const offHold = (jobId: string) => { const j = useStore.getState().jobs[jobId]; if (j?.hold) setStatus(jobId, underHold(j)) }

/** the menu's own lines, to go in a menu that has others too */
export function StatusItems({ job, after }: { job: Job; /** once one is picked */ after?: (to: StatusKey) => void }) {
  const at = statusOf(job)
  const pick = (to: StatusKey, why?: string) => () => { setStatus(job.id, to, why); after?.(to) }
  return (
    <>
      {at === 'hold' && <><MenuItem icon={<Play className="h-4 w-4" />} hint={`Back to ${STATUS_WORD[underHold(job)].toLowerCase()}`} onSelect={pick(underHold(job))} data-status-off-hold>Take it off hold</MenuItem><MenuSep /></>}
      <MenuLabel>Where it’s up to</MenuLabel>
      {(['coming', 'progress', 'touchups', 'done'] as const).map((k) => <MenuItem key={k} checked={at === k} onSelect={pick(k)} data-status-pick={k}>{STATUS_WORD[k]}</MenuItem>)}
      <MenuSep />
      <MenuLabel>On hold</MenuLabel>
      {HOLDS.map((h) => <MenuItem key={h.why} checked={at === 'hold' && job.hold?.reason === h.why} onSelect={pick('hold', h.why)} data-status-hold={h.why}>{h.until}</MenuItem>)}
    </>
  )
}
/** a job's status, tapped to change it. Whoever can't: just the word */
export function StatusMenu({ job, trigger, align = 'start', more, after }: { job: Job; trigger: React.ReactElement; align?: 'start' | 'end'; /** what else can be done with it here, under its own line */ more?: React.ReactNode; after?: (to: StatusKey) => void }) {
  const role = useStore((s) => s.role)
  if (!canSetStatus(role, job)) return trigger
  return <Menu align={align} width={232} trigger={trigger}><StatusItems job={job} after={after} />{more && <><MenuSep />{more}</>}</Menu>
}
