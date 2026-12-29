/* What's late, in one window: "2 late" on Today opens it. Yours only, one plain line each: what it is, its project under it,
 * the day it was due. Tap one: it opens, and everything about it is there. And what has no day yet: it needs one.
 * (Dec 28, 20:58, Jacob: "every time I open a sign in… it says 50 needs you") It never opens by itself any more: not at
 * sign-in, not at 1 PM. */
import { useStore, meOf, NOW, type Store } from '@/tileos/store'
import { Modal } from '@/tileos/components/ui/overlay'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, type PersonKey, type Role } from '@/tileos/data/model'
import { TODAY, md } from '@/tileos/lib/today'
import { plateNow, plateOf, taskIso, type PlateItem } from './mytasks'
import { openStep } from './stepwin'

const S = () => useStore.getState()
/** what's late on one person's plate (one project's, when one is picked): tasks and getting-ready steps past their date.
 *  The "2 late" on Today and the window it opens both count these */
export const lateOf = (s: Store, role: Role, who?: PersonKey | null, job = 'all'): PlateItem[] => plateNow(s, role, who || null).filter((x) => x.b === 'overdue' && (x.kind === 'task' || x.kind === 'step') && (job === 'all' || (x.job?.id || x.t?.jobId) === job))
const titleOf = (x: PlateItem) => (x.kind === 'step' ? x.v!.short || x.v!.label : x.t!.short || x.t!.title)
const jobOf = (s: Store, x: PlateItem) => (x.kind === 'step' ? x.job : s.jobs[x.t!.jobId])

/** "Remind": it goes to that person's phone and their screen, it's written on the task — and it counts as checking in: off the
 *  admin's list until it's late that many more work days */
export function remind(who: PersonKey, items: PlateItem[], note?: string) {
  const me = meOf(S().role)
  const nudge = { by: me, at: Date.now().toString(36), day: TODAY }
  const checkIn = { by: me, day: TODAY, ...(note ? { note } : {}) }
  S().commit((st) => {
    items.forEach((x) => {
      if (x.kind === 'task') {
        const t = st.tasks.find((y) => y.id === x.t!.id)
        if (!t) return
        t.nudge = nudge
        t.checkIn = checkIn
        t.log.push({ date: NOW, who: me, text: `Reminded ${PEOPLE[t.owner]?.short || ''}. It was due ${x.iso ? md(x.iso) : 'before today'}${note ? ` · ${note}` : ''}` })
      } else if (x.job && x.v) {
        const recs = (st.stepRecs[x.job.id] ||= {})
        const r = (recs[x.v.key] ||= {})
        r.nudge = nudge
        r.checkIn = checkIn
      }
    })
  }, `Reminder sent to ${PEOPLE[who]?.short || 'them'}`, { sub: 'On their phone now. Still not done in a few work days: it’s back on your Today.', undo: false })
}

/** (Dec 7) a to-do of your own with no day and nothing done on it today: it can't just sit there, it needs a day. Not one
 *  that's urgent (that's today), not "this week" (that has its Friday) */
const noDayOf = (s: Store, role: Role): PlateItem[] => {
  const me = meOf(role)
  return plateOf(s, role).filter((x) => x.kind === 'task' && !!x.t && x.t.state === 'now' && x.t.owner === me && !x.t.urgent && !x.t.step && !x.t.goOver && !taskIso(x.t) && !/this week/i.test(x.t.due || '') && !(x.t.log || []).some((l) => l.date === NOW))
}

function Row({ title, where, day, late, onOpen, attrs }: { title: string; where: string; day?: string; late?: boolean; onOpen: () => void; attrs?: Record<string, string> }) {
  return (
    <button type="button" onClick={onOpen} className="row-hover flex min-h-[3.375rem] w-full min-w-0 items-center gap-4 border-t border-line-2 py-2 text-left outline-none first:border-t-0 focus-visible:bg-wash" {...attrs}>
      <span className="min-w-0 flex-1">
        <span className="block break-words text-[0.9375rem] leading-snug text-ink">{title}</span>
        <span className="mt-0.5 block break-words text-[0.8125rem] leading-snug text-muted">{where}</span>
      </span>
      {day && <span className={cn('shrink-0 text-[0.875rem] tnum', late ? 'text-bad-600' : 'text-muted')}>{day}</span>}
    </button>
  )
}
export function LateModal({ who, role, job, level }: { who?: PersonKey; role?: Role; job?: string; level: number }) {
  const s = useStore()
  const late = lateOf(s, role || s.role, who, job), noDay = who || (job && job !== 'all') ? [] : noDayOf(s, s.role)
  const where = (x: PlateItem) => jobOf(s, x)?.name || 'Company'
  const open = (x: PlateItem) => { if (x.kind === 'step' && x.job && x.v) openStep(x.job.id, x.v.key); else if (x.t) S().open({ t: 'task', id: x.t.id }) }
  return (
    <Modal level={level} size="md" fit onClose={s.close} title={late.length ? `${late.length} late` : noDay.length ? `${noDay.length} with no day` : 'Nothing is late'}>
      {late.length > 0 && <div className="flex flex-col" data-late-mine>{late.map((x) => <Row key={x.key} title={titleOf(x)} where={where(x)} day={x.iso ? (x.iso < TODAY ? md(x.iso) : undefined) : 'Before today'} late onOpen={() => open(x)} attrs={{ 'data-late-key': x.key }} />)}</div>}
      {noDay.length > 0 && (
        <section className={cn(late.length > 0 && 'mt-6')} data-late-noday>
          {late.length > 0 && <div className="pb-1 text-[0.9375rem] font-semibold text-ink">No day yet <span className="font-normal text-muted">{noDay.length}</span></div>}
          <div className="flex flex-col">{noDay.map((x) => <Row key={x.key} title={titleOf(x)} where={where(x)} onOpen={() => open(x)} attrs={{ 'data-noday-key': x.key }} />)}</div>
        </section>
      )}
      {!late.length && !noDay.length && <div className="pb-2 text-[0.9375rem] text-muted">Everything on your Today is on time.</div>}
    </Modal>
  )
}
