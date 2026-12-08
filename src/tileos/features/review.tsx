/* (Dec 8) Someone else's to-dos, looked over: what's in their court (Yaakov's) isn't line by line on your Today — one
 * line, "Review Yaakov's to-dos", and this window: what's on their Today right now, late first, each line opening it.
 * Reviewed (or reminded about what's late): off your Today till tomorrow. Their whole list: Today, Mine → their name */
import * as React from 'react'
import { BellRing, Check, UserRoundCheck } from 'lucide-react'
import { useStore, meOf } from '@/tileos/store'
import { Modal } from '@/tileos/components/ui/overlay'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import { TODAY } from '@/tileos/lib/today'
import { ListHead, WinTile } from './winhead'
import { partsOf, roleOfPerson, TodayLines, type Line } from './mytasks'
import { lateNow, recordCheckIn } from './teamreport'
import { remind } from './late'
import { ignoreKey, reviewIgnore } from './ignore'

/** a line that's late: its day gone by */
const isLate = (l: Line) => (l.k === 'plate' ? l.x.b === 'overdue' : false)

export function ReviewModal({ who, level }: { who: PersonKey; level: number }) {
  const s = useStore()
  const me = meOf(s.role)
  const name = PEOPLE[who]?.short || 'Them'
  /* their Today, as they see it: what's urgent, then the day (what's late first) */
  const lines: Line[] = partsOf(s, roleOfPerson(s, who), who, 'today', 'all')
    .filter((p) => p.key === 'urgent' || p.key === 'today')
    .flatMap((p) => p.lines)
    .filter((l) => !(l.k === 'plate' && l.x.kind === 'review'))
  const lateN = lines.filter(isLate).length
  const late = lateNow(s, who)
  const done = (how: 'reviewed' | 'remind') => {
    const items = lateNow(useStore.getState(), who)
    if (how === 'remind' && items.length) remind(who, items.map((c) => c.x))
    else if (how === 'reviewed' && items.length) recordCheckIn(who, items)
    /* off your Today till tomorrow */
    useStore.getState().commit((x) => { x.ignored ||= {}; x.ignored[ignoreKey(me, reviewIgnore(who))] = { day: TODAY } }, how === 'reviewed' && !items.length ? `Reviewed ${name}’s to-dos` : undefined, { undo: false, sub: 'Off your Today till tomorrow.' })
    s.close()
  }
  return (
    <Modal
      level={level}
      size="md"
      side
      onClose={s.close}
      title={`${name}’s to-dos`}
      header={<ListHead kind={{ icon: <UserRoundCheck />, label: 'Review' }} title={`${name}’s to-dos`} who={who} me={me} when="Today"
        status={lines.length ? `${lines.length} on ${name}’s Today${lateN ? ` · ${lateN} late` : ''}` : `Nothing on ${name}’s Today`} statusTone={lateN ? 'late' : 'quiet'} attrs={{ 'data-review-head': who }}
        actions={
          <>
            <WinTile main icon={<Check />} onClick={() => done('reviewed')} data-review-done>Reviewed</WinTile>
            {late.length > 0 && <WinTile icon={<BellRing />} onClick={() => done('remind')} data-review-remind>Remind {name}</WinTile>}
          </>
        } />}
    >
      {lines.length > 0
        ? <div data-review-lines><TodayLines lines={lines} me={who} person={who} /></div>
        : <div className="rounded-[1rem] bg-pure px-4 py-6 text-center text-[0.9375rem] text-muted" data-review-none>Nothing on {name}’s Today right now.</div>}
    </Modal>
  )
}
