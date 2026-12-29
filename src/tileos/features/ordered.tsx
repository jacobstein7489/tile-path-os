/* Ordered (or bought): how it gets to the job, and the day it should be there. Then it's followed to the end by
 * itself, so nobody has to remember it:
 *   the store delivers     it waits on the store; that day it's back on Today: Came in? → It came · Not yet
 *   someone picks it up    it's on their Today that day (Bring to 401 North 5th: … · On the way · Dropped off), and
 *                          whoever ordered it hears when it's on the way and when it's there
 *   bought, it's there     done */
import * as React from 'react'
import { ChevronLeft } from 'lucide-react'
import { useStore, addHist, meOf, NOW, clockNow } from '@/tileos/store'
import { Button } from '@/tileos/components/ui/core'
import { DatePresets } from '@/tileos/components/ui/overlay'
import { openWhatsAppTo } from '@/tileos/lib/share'
import { PEOPLE, crewInfo, type PersonKey } from '@/tileos/data/model'
import type { Task } from '@/tileos/data/work'
import { TODAY, isoFromLabel, addDays, dow, dayShort } from '@/tileos/lib/today'
import { whatOf } from './nextstep'
/** the days to pick from, in order: Today, Tomorrow, then the next work days ("Fri", "Next Mon", "Tue") */
const NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const daysAhead = (from = 0) => {
  const out = ['Today', 'Tomorrow'].slice(from)
  for (let i = 2; out.length < 5 - from && i < 10; i++) { const w = dow(addDays(TODAY, i)); if (w > 0 && w < 6) out.push(w === 1 ? 'Next Mon' : NAMES[w]) }
  return out
}
/** "tomorrow", "on Thu" — the day, said in a sentence */
const onDay = (d: string) => (/^(today|tomorrow)$/i.test(d) ? d.toLowerCase() : `on ${d}`)
/** the store it comes from: the project's tile store (Change the project's details), else "the store" */
const storeOf = (t: Pick<Task, 'jobId'>) => useStore.getState().jobs[t.jobId]?.tileStore || ''
/** it came: done (whoever watches it hears) */
export const cameIn = (id: string) => useStore.getState().completeTask(id, 'Came in')
/** not here yet: back on Today on the new day */
export function notYet(id: string, day: string) {
  const S = useStore.getState()
  S.commit((st) => {
    const x = st.tasks.find((y) => y.id === id)
    if (!x) return
    x.followUp = day
    x.followUps = (x.followUps || 0) + 1
    ;(x.log ||= []).push({ date: NOW, time: clockNow(), who: meOf(st.role), text: `Not here yet · back ${day}` })
  }, `Not here yet · back ${onDay(day)}`, { tone: 'wait', sub: 'That day it’s back on Today.' })
}

/** not here yet on its day: when now (it's back on Today that day) */
export function NotYetPanel({ t, onDone }: { t: Task; onDone: () => void }) {
  const [day, setDay] = React.useState('Tomorrow')
  return (
    <div data-not-yet-panel>
      <div className="text-[0.9375rem] font-semibold text-ink">When should it be there now?</div>
      <div className="mb-0.5 mt-0.5 text-[0.8125rem] text-muted">From {t.waitingOn || 'the store'}. That day it’s back on Today.</div>
      <div className="mt-3"><DatePresets value={day} onPick={setDay} presets={daysAhead(1)} /></div>
      <div className="mt-5 flex justify-end">
        <Button variant="primary" className="max-sm:h-12 max-sm:flex-1 max-sm:text-[1rem]" onClick={() => { notYet(t.id, day); onDone() }} data-not-yet-save>Save</Button>
      </div>
    </div>
  )
}

/* ---------------- (Dec 21) ordered already: when it's coming, and everyone knows ----------------
 * Jacob: "the installer needs to know when it's coming… I should have an option ordered already, and when it's coming…
 * so everybody can be updated". Ordered some other way (a call, the store's site): the day it comes. Then it waits for
 * it (that day it's back on Today: Came in?), the project's history and its site manager have it, and the installer
 * gets it on WhatsApp, in his own chat, the words ready */
/** the project's installer: picked for it, else the crew booked on it */
export function crewOfJob(s: Pick<ReturnType<typeof useStore.getState>, 'prep' | 'bookings'>, jobId: string): PersonKey | undefined {
  const p = s.prep[jobId]?.installer
  if (p && p !== 'tbd') return p as PersonKey
  return (s.bookings.find((b) => b.jobId === jobId)?.crew as PersonKey) || undefined
}
/** their phone: on the team (Settings → Team, the Installers page), else the crew's own details */
export const phoneOf = (s: Pick<ReturnType<typeof useStore.getState>, 'team'>, who: PersonKey) => s.team.find((m) => m.key === who)?.phone || crewInfo[who]?.phone
/** "Wed, Dec 23" — today and tomorrow said as words */
const dayWords = (iso: string) => (iso === TODAY ? 'today' : iso === addDays(TODAY, 1) ? `tomorrow, ${dayShort(iso)}` : dayShort(iso))
/** what the installer gets: "Hi Philip. 4 Blinky: more tiles for powder room, coming Wed, Dec 23." */
export function comingWords(t: Pick<Task, 'title' | 'jobId'>, jobName: string | undefined, who: PersonKey, iso: string): string {
  const what = whatOf(t.title)
  const it = jobName ? what.charAt(0).toLowerCase() + what.slice(1) : what
  return `Hi ${PEOPLE[who]?.short || ''}. ${jobName ? `${jobName}: ` : ''}${it.replace(/[.\s]+$/, '')}, coming ${dayWords(iso)}.`.replace(/^Hi \. /, '')
}
/** ordered already: it waits for it, the day it comes */
export function markComing(id: string, day: string, told?: PersonKey) {
  const S = useStore.getState()
  const t = S.tasks.find((x) => x.id === id)
  if (!t) return
  const me = meOf(S.role)
  const from = storeOf(t) || 'The store'
  const what = whatOf(t.title)
  const job = S.jobs[t.jobId]
  const toldWho = told ? PEOPLE[told]?.short || 'The installer' : ''
  S.commit((st) => {
    const x = st.tasks.find((y) => y.id === id)
    if (!x) return
    x.state = 'waiting'
    x.waitingOn = from
    x.followUp = day
    x.coming = true
    ;(x.log ||= []).push({ date: NOW, time: clockNow(), who: me, text: `Ordered · comes ${day}${told ? ` · told ${toldWho}` : ''}` })
    if (!x.jobId) return
    addHist(st, x.jobId, { who: me, kind: 'material', title: `Ordered · ${what}`, detail: `Comes ${onDay(day)}${told ? `. ${toldWho} was told` : ''}` })
    /* the project's site manager hears it too */
    const site = (job?.site as PersonKey | undefined) || (st.team.find((m) => m.role === 'site' && m.status !== 'off')?.key as PersonKey | undefined)
    if (site && site !== me) st.notices.unshift({ id: 'no' + Date.now().toString(36), jobId: x.jobId, text: `${what} for ${job?.name || 'the project'} comes ${onDay(day)}`, when: 'Just now', kind: 'material', unread: true, for: [site] })
  }, `Ordered. It comes ${onDay(day)}`, { tone: 'wait', sub: told ? `${toldWho} gets it on WhatsApp. That day it’s back on your Today, to check it came.` : 'That day it’s back on your Today, to check it came.' })
}
/** the window's Ordered already: the day it comes; the installer's message, as he gets it; Save and tell him */
export function ComingPanel({ t, onDone, onBack }: { t: Task; onDone: () => void; onBack: () => void }) {
  const s = useStore()
  const job = s.jobs[t.jobId]
  const crew = job ? crewOfJob(s, job.id) : undefined
  const [day, setDay] = React.useState('')
  const iso = isoFromLabel(day)
  const words = crew && iso ? comingWords(t, job?.name, crew, iso) : ''
  const save = () => {
    if (!iso) return
    markComing(t.id, day, crew)
    if (crew) openWhatsAppTo(phoneOf(s, crew), words)
    onDone()
  }
  return (
    <div data-coming-panel>
      <div className="text-[0.9375rem] font-semibold text-ink">When is it coming?</div>
      <div className="mb-3 mt-0.5 text-[0.8125rem] text-muted">That day it’s back on your Today, to check it came.</div>
      <DatePresets value={day} onPick={setDay} presets={daysAhead()} />
      {crew && iso && (
        <div className="mt-4 rounded-xl bg-wash px-3.5 py-3" data-coming-tell={crew}>
          <div className="text-[0.8125rem] font-medium text-muted">{PEOPLE[crew]?.short || 'The installer'} gets this on WhatsApp</div>
          <p className="mt-1 text-[0.9375rem] leading-snug text-ink" data-coming-words>{words}</p>
        </div>
      )}
      <div className="mt-5 flex items-center gap-3">
        <Button variant="ghost" icon={<ChevronLeft />} onClick={onBack} data-coming-back>Back</Button>
        <Button className="ml-auto max-sm:h-12 max-sm:flex-1 max-sm:text-[1rem]" variant="primary" disabled={!iso} onClick={save} data-coming-save>{crew ? `Save and tell ${PEOPLE[crew]?.short || 'the installer'}` : 'Save'}</Button>
      </div>
    </div>
  )
}
