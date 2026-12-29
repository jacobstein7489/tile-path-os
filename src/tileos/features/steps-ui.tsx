/* The checklist on screen: the full list inside a project (Game plan tab), and a compact strip for the
 * Projects list. Every row: where it stands, the step, who has it, when, and the one button that does it. */
import { Check, Clock3, Minus } from 'lucide-react'
import { type Store } from '@/tileos/store'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, type Job, type PersonKey } from '@/tileos/data/model'
import { labelFromIso, md, TODAY } from '@/tileos/lib/today'
import { emptySpot, realOwner, type StepView, type StepState } from './steps'
import { REAL } from '@/tileos/lib/save'

/** the people a step can belong to: everyone inside with a login */
export function insidePeople(s: Pick<Store, 'team'>): PersonKey[] {
  /* the real app: a login spot nobody has taken ("Estimator") isn't a person — it's never offered as one */
  const keys = s.team.filter((m) => m.status !== 'off' && m.role !== 'client' && m.role !== 'crew' && !(REAL.cloud && emptySpot(s, m.key))).map((m) => m.key)
  return Array.from(new Set(keys))
}
/** who can do or check work on site — real people only: the project's site manager first, then the company's site
 *  managers, then its admins */
export function fieldPeople(s: Pick<Store, 'team' | 'rules'>, job?: Pick<Job, 'site'>): PersonKey[] {
  const ours = insidePeople(s)
  const roleOf = (k: string) => s.team.find((m) => m.key === k)?.role || ''
  const list = ours.filter((k) => ['site', 'owner', 'pm'].includes(roleOf(k)))
  const site = job?.site ? realOwner(s, job.site as PersonKey) : undefined
  return Array.from(new Set([...(site && list.includes(site) ? [site] : []), ...list.filter((k) => roleOf(k) === 'site'), ...list]))
}

/** where a step stands, the same mark everywhere: ✓ done · ● to do · ◷ waiting · ! problem · ○ not yet · – not needed */
export function StepIcon({ state, size = 26 }: { state: StepState; size?: number }) {
  const box = { width: size, height: size }
  const ic = size >= 26 ? 'h-3.5 w-3.5' : size > 16 ? 'h-3 w-3' : 'h-2.5 w-2.5'
  if (state === 'done') return <span style={box} className="inline-flex shrink-0 items-center justify-center rounded-full bg-[#2c4a3e] text-white"><Check className={ic} strokeWidth={3.2} /></span>
  if (state === 'bad') return <span style={{ ...box, fontSize: Math.round(size * 0.58) }} className="inline-flex shrink-0 items-center justify-center rounded-full bg-bad-500 font-black leading-none text-white">!</span>
  if (state === 'wait') return <span style={box} className="inline-flex shrink-0 items-center justify-center rounded-full bg-white text-[#7a8494] ring-[0.09375rem] ring-inset ring-[#c6bfb4]"><Clock3 className={ic} strokeWidth={2.4} /></span>
  if (state === 'now') return <span style={box} className="inline-flex shrink-0 items-center justify-center rounded-full bg-white ring-2 ring-inset ring-ink"><span className={cn('rounded-full bg-ink', size > 16 ? 'h-2 w-2' : 'h-1.5 w-1.5')} /></span>
  if (state === 'na') return <span style={box} className="inline-flex shrink-0 items-center justify-center rounded-full bg-wash-2 text-faint"><Minus className={ic} strokeWidth={2.4} /></span>
  return <span style={box} className="inline-flex shrink-0 rounded-full border-[0.09375rem] border-dashed border-[#c9c2b7] bg-white" />
}

/** where a step is, in a few words — the same words everywhere */
export function stepWords(s: Store, job: Job, v: StepView, me: PersonKey): { text: string; tone: string } {
  const day = (iso: string) => (iso === TODAY ? 'today' : labelFromIso(iso) === 'Tomorrow' ? 'tomorrow' : labelFromIso(iso))
  const mine = v.owner === me
  switch (v.state) {
    case 'done': return { text: v.doneOn ? `Done ${v.doneOn}` : 'Done', tone: 'text-muted' }
    case 'na': return { text: 'Not needed on this project', tone: 'text-faint' }
    case 'bad': return { text: `Problem${mine ? ' · your turn' : ''}`, tone: 'font-semibold text-bad-600' }
    /* not started — it can be done any time; its own window says what it usually comes after */
    case 'later': return { text: 'Not yet', tone: 'text-muted' }
    case 'wait': {
      if (['delivered', 'matin'].includes(v.key)) return { text: v.due ? `Coming ${day(v.due)}` : 'On the way', tone: 'text-warn-700' }
      if (['design', 'walk'].includes(v.key)) return { text: v.due ? `Set for ${day(v.due)}` : 'Set', tone: 'text-warn-700' }
      const rec = s.stepRecs[job.id]?.[v.key]
      const task = v.taskId ? s.tasks.find((x) => x.id === v.taskId) : undefined
      const ipo = v.key === 'confirmed' ? [...s.ipos].reverse().find((x) => x.jobId === job.id && !x.extra) : undefined
      const on = rec?.wait?.on || task?.waitingOn || (v.key === 'qty' ? 'the store’s new paperwork' : ipo ? PEOPLE[ipo.crew]?.short : '')
      const back = v.due ? (v.due <= TODAY ? ' · follow up today' : ` · back ${day(v.due)}`) : ''
      return { text: `${on ? `Waiting on ${on}` : 'Waiting'}${back}`, tone: 'text-warn-700' }
    }
    default: {
      if (v.due && v.due < TODAY) return { text: `Late · was due ${labelFromIso(v.due)}`, tone: 'font-semibold text-bad-600' }
      if (mine) return { text: `Your turn${v.due ? ` · due ${day(v.due)}` : ''}`, tone: 'font-semibold text-brand-700' }
      return { text: v.due ? `Due ${day(v.due)}` : 'To do', tone: 'text-ink-2' }
    }
  }
}
export { md }
