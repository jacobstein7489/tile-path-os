/* (Dec 22, Jacob: "Leads… the way I explained to you": a list too, not just a map; bring in the leads we have; a goal —
 * reaching out to so many existing and new customers; who to contact, who was contacted and what they said — for David
 * and a sales manager too.)
 *   (Dec 23) this week's three goals, each counted from one tap on a lead; the pipeline; a lead has its projects (job sites), each a pin.
 *   (Dec 31, 8:44: "the leads page can use some help. It's not that premium, easy… you add a comment, you can edit it, you can delete it… I want
 *   to start bringing in stuff there… this is probably one of the most important things") The same page as Estimates: the steps on top, one line
 *   each under them, the ones to call today first. A lead's window is every window's (leadwin): Call on the green, what they said in one tap,
 *   the comments, each one's words his to change or delete. Bringing them in: leadread */
import * as React from 'react'
import { Phone, Plus, Upload, Users, PhoneOutgoing, MessageCircle, Calculator, Send, CircleCheckBig, PauseCircle, Layers } from 'lucide-react'
import { useStore, meOf, newTask, closeTasks, toTrash, clockNow, type Store } from '@/tileos/store'
import { Button, TextInput } from '@/tileos/components/ui/core'
import { Modal } from '@/tileos/components/ui/overlay'
import { Bubbles, EmptyState, HEAD_ROW, Pager, ROW_H, STICKY_HEAD, StatusBand, usePageSize, type BubbleColor } from '@/tileos/components/ui/page'
import { FormHead } from './formkit'
import { FitLine } from '@/tileos/components/ui/fit'
import { cn } from '@/tileos/lib/utils'
import { TODAY, addDays, md, dow, labelFromIso, pickedLabel, workday } from '@/tileos/lib/today'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import { LEAD_STEPS, ANSWERS, GOALS0, stepLabel, stepFromStage, type Lead, type LeadLog, type LeadStep, type LeadProject, type LeadGoals } from '@/tileos/data/leads'
import { curRev, revTotal } from '@/tileos/data/estimates'
import { insidePeople } from './steps-ui'

const S = () => useStore.getState()
export const nid = (p = 'ld') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)
const monday = (iso: string) => addDays(iso, -((dow(iso) + 6) % 7))
/** an answer or a touch already in its history: they were reached before */
const REACHED = /^(Reached|Interested|Call back|No answer|Wants a price|Not now|Called|Visited|Followed up)/
const touched = (g: LeadLog) => !!g.kind || REACHED.test(g.what)
/** which of its calls was the first one (a new call; the rest are follow-ups): worked out again when a line is taken off */
const firsts = (l: Lead) => { let had = false; l.log.forEach((g) => { if (!touched(g)) return; if (g.kind) { if (g.kind === 'call' && !had) g.first = true; else delete g.first } had = true }) }
/** (Dec 23) this week's goals, each person's own: new calls, visits, follow-ups — counted from their calls and visits */
export function weekDone(leads: Lead[], who: PersonKey): LeadGoals {
  const from = monday(TODAY)
  const out: LeadGoals = { calls: 0, visits: 0, follows: 0 }
  leads.forEach((l) => l.log.forEach((g) => {
    if (g.date < from || g.date > TODAY || g.who !== who || !g.kind) return
    if (g.kind === 'visit') out.visits++
    else if (g.first) out.calls++
    else out.follows++
  }))
  return out
}
export const goalsOf = (s: Pick<Store, 'rules'>, who: PersonKey): LeadGoals => ({ ...GOALS0, ...(s.rules.leadGoals?.[who] || {}) })
/** (Dec 23) where a lead is: its estimate's place once it has one (pricing, sent, won, lost), else its own */
export function stepOf(s: Pick<Store, 'jobs'>, l: Lead): LeadStep {
  const j = l.jobId ? s.jobs[l.jobId] : undefined
  return (j && stepFromStage(j.stage)) || l.step
}
export const OPEN = (k: LeadStep) => k !== 'won' && k !== 'no'
/** (Dec 23) what a lead comes to: its estimate's total (the project's contract once it's ours) */
export function leadWorth(s: Pick<Store, 'jobs' | 'estimates'>, l: Lead): number {
  const ids = [l.jobId, ...(l.projects || []).map((p) => p.jobId)].filter((x): x is string => !!x)
  return Array.from(new Set(ids)).reduce((n, id) => {
    const est = s.estimates.find((e) => e.jobId === id)
    const v = est ? revTotal(curRev(est)) : 0
    return n + (v || s.jobs[id]?.contract || 0)
  }, 0)
}
/** "$84k", "$1.2M" — a pipeline's money, short */
export const kMoney = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}k` : `$${Math.round(n)}`)
/** its follow-up to-do: on its owner's Today on its day (one at a time — the old one goes) */
function followUp(st: Store, l: Lead, day?: string) {
  if (l.taskId) closeTasks(st, [l.taskId], 'Followed up')
  l.taskId = undefined
  l.next = day
  if (!day || ['won', 'no'].includes(l.step)) { l.next = undefined; return }
  const who = l.owner || meOf(st.role)
  const t = newTask(st, { jobId: '', title: `Follow up with ${l.name}${l.company && l.company !== l.name ? ` (${l.company})` : ''}`, type: 'Pricing', owner: who, for: ['owner'], due: day <= TODAY ? 'Today' : pickedLabel(day), lead: l.id } as any)
  l.taskId = t.id
}
type NewLead = Omit<Lead, 'id' | 'log' | 'made' | 'step' | 'projects'> & { projects?: (string | { address: string; pin?: { lat: number; lng: number } })[] }
/** Google's address without the country: everybody's is here */
const plainAddress = (a: string) => a.replace(/,?\s*(USA|United States)\s*$/i, '').trim()
const ten = (p?: string) => (p || '').replace(/\D/g, '').slice(-10)
const same = (a?: string, b?: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase()
/** on Leads already: the same phone, or the same name (and company) */
export const already = (ls: Lead[], x: { name: string; company?: string; phone?: string }) => ls.some((l) => (ten(x.phone).length === 10 && ten(l.phone) === ten(x.phone)) || (same(l.name, x.name) && (!x.company || !l.company || same(l.company, x.company))))
export function addLeads(list: NewLead[], msg?: string) {
  if (!list.length) return
  let added = 0
  const fresh = list.filter((x, i) => !already(S().leads || [], x) && !list.slice(0, i).some((y) => same(y.name, x.name) && same(y.company || '', x.company || '')))
  const had = list.length - fresh.length
  S().commit((st) => {
    if (!st.leads) (st as any).leads = []
    const me = meOf(st.role)
    fresh.forEach((x) => {
      const projects: LeadProject[] = (x.projects || []).map((a) => (typeof a === 'string' ? { address: plainAddress(a) } : { ...a, address: plainAddress(a.address) })).filter((a) => !!a.address).map((a) => ({ id: nid('lp'), ...a, step: 'new' as const, by: me, made: TODAY }))
      st.leads.push({ ...x, projects: projects.length ? projects : undefined, id: nid(), step: 'reach', made: TODAY, log: [{ date: TODAY, time: clockNow(), who: me, what: 'Added' }] } as Lead)
      added++
    })
  }, msg || (added === 1 ? `${fresh[0].name} is on Leads` : `${added} leads added`), had ? { sub: `${had} ${had === 1 ? 'was' : 'were'} on Leads already.` } : undefined)
}
/** (Dec 23, Jacob's voice note on WhatsApp: "I want to price something… a job in Lakewood… let me know when you can stop
 *  by" — and nothing happened) someone asking for a price on WhatsApp: on Leads with their number and what they said,
 *  and a Call back on Today (whose Today: the one going through the messages, the admin). The same number already a
 *  lead: their new words go on it, and the call back is today */
export function leadFromMessage(x: { name: string; phone?: string; place?: string; what?: string; words: string }): { lead: string; task: string } | undefined {
  let out: { lead: string; task: string } | undefined
  S().commit((st) => {
    if (!st.leads) (st as any).leads = []
    const me = meOf(st.role)
    const had = x.phone && ten(x.phone).length === 10 ? st.leads.find((l) => ten(l.phone) === ten(x.phone) && !['won', 'no'].includes(l.step)) : undefined
    const client = x.phone ? Object.values(st.clients || {}).find((c: any) => ten(c?.phone) === ten(x.phone) || (c?.contacts || []).some((k: any) => ten(k?.phone) === ten(x.phone))) as any : undefined
    const l: Lead = had || { id: nid(), name: x.name, phone: x.phone, address: x.place || undefined, kind: client ? 'client' : 'new', clientId: client?.id, step: 'reach', owner: me, source: 'WhatsApp', made: TODAY, log: [] }
    if (!had) st.leads.push(l)
    if (!l.address && x.place) l.address = x.place
    /* (Dec 23) the place they asked about: one of its projects */
    if (x.place && !(l.projects || []).some((p) => same(p.address, x.place))) (l.projects ||= []).push({ id: nid('lp'), address: x.place, step: 'new', by: me, made: TODAY, note: x.what })
    l.note = [l.note, x.what ? `${x.what.replace(/\.$/, '')}.` : '', `“${x.words.trim().slice(0, 400)}”`].filter(Boolean).join(' ').slice(0, 900)
    l.log.push({ date: TODAY, who: me, what: had ? 'Wrote again on WhatsApp' : 'Came in on WhatsApp' })
    if (l.taskId) closeTasks(st, [l.taskId], 'Followed up')
    const t = newTask(st, { jobId: '', title: `Call back ${l.name}${x.what ? `: ${x.what.replace(/\.$/, '')}` : ''}`.slice(0, 90), detail: x.words.trim().slice(0, 600), type: 'Pricing', owner: l.owner || me, for: ['owner'], due: 'Today', lead: l.id } as any)
    l.taskId = t.id
    l.next = TODAY
    out = { lead: l.id, task: t.id }
  }, `${x.name} is on Leads`, { undo: false })
  return out
}
/** the week's count after one more, in words: "1 of 3 new calls this week" */
function goalWords(kind: keyof LeadGoals): string {
  const s = S()
  const me = meOf(s.role)
  const d = weekDone(s.leads || [], me)[kind] + 1
  const g = goalsOf(s, me)[kind]
  const word = kind === 'calls' ? 'new calls' : kind === 'visits' ? (g === 1 ? 'visit' : 'visits') : 'follow-ups'
  return g ? `${d} of ${g} ${word} this week.` : ''
}
/** a work day to be in touch again, that many days on */
const onDay = (n: number) => workday(addDays(TODAY, n))
/** (Dec 31) how it went, one tap: a call or a visit and what they said. In its history, this week's goals count it (a call to someone never
 *  reached before is a new call; after that, a follow-up), where it's up to, and the next follow-up is set */
export function wentLead(id: string, kind: 'call' | 'visit', key: string) {
  const a = ANSWERS.find((x) => x.key === key), l0 = (S().leads || []).find((x) => x.id === id)
  if (!a || !l0) return
  const first = !l0.log.some(touched), day = a.days ? onDay(a.days) : undefined
  const goal: keyof LeadGoals = kind === 'visit' ? 'visits' : first ? 'calls' : 'follows', count = goalWords(goal)
  S().commit((st) => {
    const l = st.leads.find((x) => x.id === id)
    if (!l) return
    l.log.push({ date: TODAY, time: clockNow(), who: meOf(st.role), what: `${kind === 'visit' ? 'Visited' : 'Called'}. ${a.label}`, kind, ...(first && kind === 'call' ? { first } : {}) })
    l.step = a.step
    followUp(st, l, day)
  }, a.label, { tone: 'done', sub: [day ? `Follow up ${dayWord(day)}.` : '', count].filter(Boolean).join(' ') || undefined })
}
/** "tomorrow", "Mon", "Jan 14" */
export const dayWord = (iso: string) => labelFromIso(iso).replace(/^(Today|Tomorrow)$/, (x) => x.toLowerCase())
/** (Dec 31, Jacob: "you add a comment, you can edit it, you can delete it") a comment on a lead */
export function noteLead(id: string, text: string): number {
  const v = text.trim()
  let at = -2
  if (!v) return at
  S().commit((st) => { const l = st.leads.find((x) => x.id === id); if (l) { l.log.push({ date: TODAY, time: clockNow(), who: meOf(st.role), what: v }); at = l.log.length - 1 } }, undefined, { undo: false })
  return at
}
/** a line of its history, its words changed. at: its place; -1: what was known when it came in */
export function editLeadLine(id: string, at: number, text: string) {
  const v = text.trim()
  if (!v) return
  S().commit((st) => { const l = st.leads.find((x) => x.id === id), g = l?.log[at]; if (!l) return; if (at < 0) l.note = v; else if (g && g.what !== v) { g.what = v; g.edited = true } }, undefined, { undo: false })
}
/** …taken off. A call that wasn't one isn't counted any more; nobody reached yet: it's one to reach again */
export function dropLeadLine(id: string, at: number) {
  S().commit((st) => {
    const l = st.leads.find((x) => x.id === id)
    if (!l) return
    if (at < 0) { delete l.note; return }
    l.log.splice(at, 1)
    firsts(l)
    if (l.step === 'reached' && !l.log.some(touched)) l.step = 'reach'
  }, 'Deleted')
}
/** what a comment says by itself (features/leadread reads it): that it was a call or a visit, what they said, the day to be in touch again */
export function noteMeans(id: string, at: number, m: { how?: 'call' | 'visit'; answer?: string; day?: string }) {
  const l0 = (S().leads || []).find((x) => x.id === id), g0 = l0?.log[at], a = ANSWERS.find((x) => x.key === m.answer)
  if (!l0 || !g0 || !(m.how || a || m.day)) return
  const first = !l0.log.slice(0, at).some(touched), step = a?.step || (m.how && l0.step === 'reach' ? 'reached' : l0.step), day = m.day || (a?.days ? onDay(a.days) : m.how && (!l0.next || l0.next <= TODAY) && OPEN(step) ? onDay(3) : undefined)
  const goal: keyof LeadGoals | undefined = m.how === 'visit' ? 'visits' : m.how ? (first ? 'calls' : 'follows') : undefined, count = goal ? goalWords(goal) : ''
  S().commit((st) => {
    const l = st.leads.find((x) => x.id === id), g = l?.log[at]
    if (!l || !g) return
    if (m.how) { g.kind = m.how; if (first && m.how === 'call') g.first = true }
    l.step = step
    if (day) followUp(st, l, day); else if (!OPEN(step)) followUp(st, l)
  }, step !== l0.step ? stepLabel(step) : 'Saved', { tone: 'done', sub: [day ? `Follow up ${dayWord(day)}.` : '', count].filter(Boolean).join(' ') || undefined })
}
export function setLead(id: string, patch: Partial<Lead>, msg = 'Saved', logWhat?: string) {
  S().commit((st) => {
    const l = st.leads.find((x) => x.id === id)
    if (!l) return
    /* (Dec 31) another name: its to-do says the new one */
    const old = l.name
    Object.assign(l, patch)
    if (l.name !== old) st.tasks.forEach((t) => { if (t.lead === id && t.state !== 'done') t.title = t.title.replace(old, l.name) })
    if (logWhat) l.log.push({ date: TODAY, time: clockNow(), who: meOf(st.role), what: logWhat })
    if ('next' in patch || 'owner' in patch) followUp(st, l, l.next)
  }, msg, 'step' in patch || 'next' in patch || 'owner' in patch ? undefined : { undo: false })
}
/** (Dec 23) a project of a lead's: added, changed, taken off */
export function addProject(leadId: string, p: { address: string; name?: string; pin?: { lat: number; lng: number }; note?: string }) {
  const a = plainAddress(p.address)
  if (!a) return
  S().commit((st) => {
    const l = st.leads.find((x) => x.id === leadId)
    if (!l) return
    ;(l.projects ||= []).push({ id: nid('lp'), address: a, name: p.name?.trim() || undefined, pin: p.pin, note: p.note, step: 'new', by: meOf(st.role), made: TODAY })
    l.log.push({ date: TODAY, time: clockNow(), who: meOf(st.role), what: `Added ${p.name?.trim() || a}` })
  }, `Project added to ${S().leads.find((x) => x.id === leadId)?.name || 'the lead'}`, { tone: 'done' })
}
export function setProject(leadId: string, pid: string, patch: Partial<LeadProject>, msg?: string) {
  S().commit((st) => {
    const p = st.leads.find((x) => x.id === leadId)?.projects?.find((y) => y.id === pid)
    if (p) Object.assign(p, patch, patch.address ? { address: plainAddress(patch.address) } : {})
  }, msg, { undo: false })
}
export function removeProject(leadId: string, pid: string) {
  S().commit((st) => {
    const l = st.leads.find((x) => x.id === leadId)
    if (l?.projects) l.projects = l.projects.filter((y) => y.id !== pid)
  }, 'Project deleted', { undo: true })
}

/** (Dec 31, Jacob: "if I want to delete a lead, I don't have an option. Let's say I created by mistake a lead") off Leads, with its
 *  follow-up; what was called or done stays done, and an estimate started for them stays. Kept 30 days under Done, Deleted lately */
export function deleteLead(id: string) {
  const l0 = (S().leads || []).find((x) => x.id === id)
  if (!l0) return
  S().commit((st) => {
    const l = st.leads.find((x) => x.id === id)
    if (!l) return
    const mine = st.tasks.filter((t) => t.lead === id && t.state !== 'done')
    toTrash(st, { id, kind: 'lead', title: l.company && l.company !== l.name ? `${l.name}, ${l.company}` : l.name, by: meOf(st.role), data: JSON.parse(JSON.stringify({ lead: l, tasks: mine })) })
    st.leads = st.leads.filter((x) => x.id !== id)
    st.tasks = st.tasks.filter((t) => !mine.includes(t))
  }, `${l0.name} deleted`, { close: true })
}
/* ================= the page's parts ================= */
/** the steps, in order, each with its own little color (Not now off to the side) */
const PIPE: { key: LeadStep; color: BubbleColor; icon: React.ReactNode; tag: [string, string] }[] = [
  { key: 'reach', color: 'indigo', icon: <PhoneOutgoing />, tag: ['#eaf0fc', '#2650cf'] }, { key: 'reached', color: 'cyan', icon: <MessageCircle />, tag: ['#e6f3f8', '#176b87'] }, { key: 'talking', color: 'teal', icon: <Users />, tag: ['#e7f4f2', '#176b61'] },
  { key: 'price', color: 'amber', icon: <Calculator />, tag: ['#fbf2e2', '#94590a'] }, { key: 'sent', color: 'violet', icon: <Send />, tag: ['#f1eefb', '#5a45b5'] }, { key: 'won', color: 'green', icon: <CircleCheckBig />, tag: ['#e4f2ea', '#1d7043'] }, { key: 'no', color: 'slate', icon: <PauseCircle />, tag: ['#eeeae3', '#5d594f'] },
]
/** where it's up to: the same small tag as an estimate's, all one size */
export function LeadTag({ k }: { k: LeadStep }) {
  const [bg, fg] = PIPE.find((x) => x.key === k)!.tag
  return <span className="inline-flex h-7 w-[7.25rem] shrink-0 items-center justify-center whitespace-nowrap rounded-full text-[0.8125rem] font-medium" style={{ background: bg, color: fg }} data-lead-step={k}>{stepLabel(k)}</span>
}
/** (Dec 23, Jacob: "You don't have like a pipeline") the steps on top, the same boxes as Estimates': how many at each, and what their estimates
 *  come to. Tap one: just those */
export function LeadPipeline({ step, setStep }: { step: LeadStep | 'open'; setStep: (k: LeadStep | 'open') => void }) {
  const s = useStore(), ls = s.leads || [], at = (k: LeadStep) => ls.filter((l) => stepOf(s, l) === k)
  const count = (l: Lead[]) => { const w = l.reduce((n, x) => n + leadWorth(s, x), 0); return <>{l.length}{w > 0 && <span className="ml-2 font-sans text-[0.8125rem] font-semibold tracking-normal text-ink-2 max-sm:hidden" data-pipe-worth>{kMoney(w)}</span>}</> }
  return (
    <div data-lead-pipeline>
      <Bubbles row items={[
        { key: 'open', label: 'Active', count: ls.filter((l) => OPEN(stepOf(s, l))).length, icon: <Layers />, color: 'indigo', on: step === 'open', onClick: () => setStep('open') },
        ...PIPE.map((x) => ({ key: x.key, label: LEAD_STEPS.find((y) => y.key === x.key)!.label, count: count(at(x.key)), icon: x.icon, color: x.color, on: step === x.key, onClick: () => setStep(step === x.key ? 'open' : x.key), gapBefore: x.key === 'reach' || x.key === 'won' })),
      ]} />
    </div>
  )
}
/** (Dec 23, Jacob's goals: "3 calls a week new / 1 visit a week existing/new / 3 follow ups existing potential leads") this week's three, a dot
 *  each: full when it's done. Tapped: change them. A computer: beside the page's name; a phone: one slim line on top */
export function LeadGoalsBar({ className }: { className?: string }) {
  const s = useStore(), me = meOf(s.role), goals = goalsOf(s, me), done = weekDone(s.leads || [], me)
  const items: [keyof LeadGoals, string][] = [['calls', 'New calls'], ['visits', 'Visits'], ['follows', 'Follow-ups']]
  return (
    <button type="button" onClick={() => s.open({ t: 'leadgoal' })} aria-label={`This week: ${items.map(([k, l]) => `${done[k]} of ${goals[k]} ${l.toLowerCase()}`).join(', ')}. Change your goals`} title="This week. Tap to change your goals"
      className={cn('group text-left', className)} data-lead-goals data-leads-goal-edit>
      <span className="flex items-center gap-6 max-md:grid max-md:grid-cols-3 max-md:gap-0 max-md:divide-x max-md:divide-line-2 max-md:rounded-[0.875rem] max-md:border max-md:border-line max-md:bg-pure max-md:py-2.5">
        <span className="text-[0.84375rem] text-muted max-md:sr-only">This week</span>
        {items.map(([k, label]) => {
          const n = done[k], g = goals[k], met = g > 0 && n >= g
          return (
            <span key={k} className="flex items-center gap-2 max-md:flex-col max-md:gap-1.5" data-goal={k} data-goal-n={`${n}/${g}`}>
              <span className={cn('whitespace-nowrap text-[0.84375rem] font-medium leading-5 group-hover:text-ink max-md:order-last max-md:text-[0.8125rem] max-md:leading-4', met ? 'text-ok-700' : 'text-ink-2')}>{label}</span>
              {g > 0 && g <= 5
                ? <span className="flex items-center gap-1" aria-hidden>{Array.from({ length: g }, (_, i) => <span key={i} className={cn('h-2.5 w-2.5 rounded-full', i < n ? 'bg-ok-600' : 'border-[1.5px] border-[#c6bfb2] bg-pure')} />)}{n > g && <span className="ml-0.5 text-[0.8125rem] font-semibold leading-none tnum text-ok-700">+{n - g}</span>}</span>
                : <span className={cn('whitespace-nowrap text-[0.84375rem] font-semibold leading-none tnum', met ? 'text-ok-700' : 'text-ink')} aria-hidden>{n} of {g}</span>}
            </span>
          )
        })}
      </span>
    </button>
  )
}
/** the last thing that happened with them, in its own words */
export function lastOf(l: Lead): { text: string; day: string } | null {
  const g = [...l.log].reverse().find((x) => !/^Added\b/.test(x.what))
  return g ? { text: g.what.replace(/ · /g, '. '), day: g.date === TODAY ? 'Today' : g.date === addDays(TODAY, -1) ? 'Yesterday' : md(g.date) } : l.note ? { text: l.note.replace(/\s+/g, ' '), day: '' } : null
}
const COLS = 'md:grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_5.5rem_7.25rem] md:items-center md:gap-x-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1.5fr)_5.5rem_7.25rem] xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_8.5rem_minmax(0,1.9fr)_5.5rem_7.25rem]'
/** the list, one line each. All of them: who to call today first, then the ones nobody reached yet, then what's coming up */
export function LeadsListPane({ step, q = '', who = 'all' }: { step: LeadStep | 'open'; q?: string; who?: string }) {
  const s = useStore(), leads = s.leads || [], words = q.trim().toLowerCase(), [at, setAt] = React.useState(0), [size, setSize] = usePageSize()
  React.useEffect(() => { setAt(0) }, [step, words, who])
  if (!leads.length) return (
    <div data-leads-empty>
      <EmptyState icon={<PhoneOutgoing />} title="No leads yet" sub="Bring in the list you have, in any form. Or add one, or our own clients to reach again."
        action={<div className="flex flex-wrap justify-center gap-2"><Button variant="primary" icon={<Upload />} onClick={() => s.open({ t: 'leadimport' })}>Bring in a list</Button><Button icon={<Plus />} onClick={() => s.open({ t: 'leadnew' })}>Add a lead</Button><Button icon={<Users />} onClick={() => s.open({ t: 'leadimport', clients: true })}>Our clients</Button></div>} />
    </div>
  )
  const hit = (l: Lead) => (who === 'all' || l.owner === who) && (!words || [l.name, l.company, l.phone, l.email, l.note, ...(l.projects || []).flatMap((p) => [p.name, p.address]), ...l.log.map((g) => g.what)].some((x) => (x || '').toLowerCase().includes(words)))
  /* (looked for: found wherever it's up to) */
  const all = leads.filter((l) => hit(l) && (step === 'open' ? !!words || OPEN(stepOf(s, l)) : stepOf(s, l) === step))
  const byDay = (a: Lead, b: Lead) => (a.next || '9999').localeCompare(b.next || '9999') || a.name.localeCompare(b.name), byName = (a: Lead, b: Lead) => a.name.localeCompare(b.name)
  const inPlay = (l: Lead) => OPEN(stepOf(s, l)), groups: { key: string; label: string; color: BubbleColor; list: Lead[] }[] = step !== 'open' || words ? [{ key: 'one', label: '', color: 'slate', list: all.sort(byDay) }] : [
    { key: 'today', label: 'Today', color: 'blue', list: all.filter((l) => l.next && l.next <= TODAY).sort(byDay) },
    { key: 'new', label: 'Not reached yet', color: 'indigo', list: all.filter((l) => !l.next && stepOf(s, l) === 'reach').sort(byName) },
    { key: 'soon', label: 'Coming up', color: 'teal', list: all.filter((l) => l.next && l.next > TODAY && inPlay(l)).sort(byDay) },
    { key: 'none', label: 'No day set', color: 'slate', list: all.filter((l) => !l.next && stepOf(s, l) !== 'reach' && inPlay(l)).sort(byName) },
  ]
  /* a long list, a page at a time: the groups go on from one page to the next */
  const total = groups.reduce((n, g) => n + g.list.length, 0), on = Math.min(at, Math.max(0, Math.ceil(total / size) - 1)), from = on * size
  let seen = 0
  const pages = groups.map((g) => { const first = seen; seen += g.list.length; return { ...g, all: g.list.length, list: g.list.slice(Math.max(0, from - first), Math.max(0, from + size - first)) } }).filter((g) => g.list.length)
  return (
    <div data-leads-list data-paged>
      <div className={cn(HEAD_ROW, 'px-5', COLS, STICKY_HEAD, 'max-md:hidden')} data-list-head>
        <span>Name</span><span>Company</span><span className="max-xl:hidden">Phone</span><span className="max-lg:hidden">Last</span><span>Follow up</span><span>Status</span>
      </div>
      {pages.map((g) => (
        <section key={g.key} data-lead-group={g.key}>
          {g.label && <StatusBand color={g.color} label={g.label} count={g.all} attrs={{ 'data-lead-group-head': g.key }} />}
          {g.list.map((l) => <LeadRow key={l.id} l={l} k={stepOf(s, l)} today={g.key === 'today'} />)}
        </section>
      ))}
      <Pager at={on} total={total} onAt={setAt} size={size} onSize={setSize} />
      {!all.length && <EmptyState title={words ? 'Nothing matches' : 'Nobody here'} sub={words ? 'Looked in the names, the projects and the comments.' : undefined} />}
    </div>
  )
}
const LeadRow = React.memo(function LeadRow({ l, k, today }: { l: Lead; k: LeadStep; today?: boolean }) {
  const open = () => S().open({ t: 'lead', id: l.id }), last = lastOf(l), np = (l.projects || []).length
  const company = l.company && l.company !== l.name ? l.company : l.kind === 'client' ? 'Our client' : ''
  /* (Dec 23, Jacob: "It still says late… I don't need this") one that's late is under Today, and says nothing */
  const when = !OPEN(k) || !l.next || today ? '' : labelFromIso(l.next)
  const lastWords = last ? last.text : np ? (np === 1 ? l.projects![0].name || l.projects![0].address.split(',')[0] : `${np} projects`) : ''
  return (
    <div role="button" tabIndex={0} onClick={open} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open() }} className={cn(ROW_H, 'block w-full cursor-pointer border-t border-line-2 px-5 py-2 text-left transition-colors row-hover first:border-t-0 focus-visible:outline-none max-md:px-4 max-md:py-2', COLS)} data-lead={l.id}>
      <span className="min-w-0 break-words text-[0.9375rem] font-medium leading-5 text-ink max-md:hidden" data-lead-name>{l.name}</span>
      <span className="min-w-0 break-words text-[0.875rem] leading-5 text-ink-2 max-md:hidden">{company}</span>
      <span className="whitespace-nowrap text-[0.875rem] tnum text-ink-2 max-xl:hidden">{l.phone && <a href={telOf(l.phone)} onClick={(e) => e.stopPropagation()} className="hover:text-ink hover:underline" data-lead-tel>{phoneWords(l.phone)}</a>}</span>
      <span className="grid min-w-0 grid-cols-[4.5rem_minmax(0,1fr)] items-baseline max-lg:hidden" data-lead-last><span className="whitespace-nowrap text-[0.875rem] tnum text-muted">{last?.day}</span>{lastWords && <FitLine text={lastWords} className="text-[0.875rem] leading-5 text-ink-2" />}</span>
      <span className="whitespace-nowrap text-[0.875rem] tnum text-ink-2 max-md:hidden" data-lead-when>{when}</span>
      <span className="flex max-md:hidden"><LeadTag k={k} /></span>
      {/* a phone: who, and Call right there */}
      <span className="flex min-w-0 items-center gap-3 md:hidden">
        <span className="min-w-0 flex-1">
          <span className="block break-words text-[1rem] font-medium leading-snug text-ink">{l.name}</span>
          {(company || when) && <span className="block break-words text-[0.875rem] leading-snug text-muted">{[company, when].filter(Boolean).join(' · ')}</span>}
        </span>
        {OPEN(k) && l.phone ? <a href={telOf(l.phone)} onClick={(e) => { e.stopPropagation(); setTimeout(open, 250) }} aria-label={`Call ${l.name}`} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-wash-2 text-ink active:bg-wash-3" data-lead-call><Phone className="h-[1.125rem] w-[1.125rem]" /></a> : <LeadTag k={k} />}
      </span>
    </div>
  )
})
export const telOf = (p: string) => `tel:${p.replace(/ext.*$/i, '').replace(/[^\d+]/g, '')}`
/** "(732) 555-0142": ten digits the way everybody writes them, anything else as it was typed */
export const phoneWords = (p: string) => { const d = p.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); return d.length === 10 && !/ext|x\d/i.test(p) ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : p }

/** what goes with a lead, in the warning */
export function goesToo(s: Store, l: Lead): string {
  const w = [l.next && 'follow-up', (l.projects || []).length === 1 ? 'project' : (l.projects || []).length ? 'projects' : ''].filter(Boolean)
  return `${l.jobId && s.jobs[l.jobId] ? 'Its estimate stays. ' : w.length ? `Its ${w.join(' and its ')} ${w.length > 1 || w[0] === 'projects' ? 'go' : 'goes'} too. ` : ''}You can put it back for 30 days.`
}

/** (Dec 23, Jacob: "which project you drive around… which project belongs to who") a place on the map — a new house
 *  being built, an address found — into a lead's projects: pick whose (the builder, the GC), a new lead, or "Don't know
 *  yet" (a lead to find out who's building it) */
export function LeadPickModal({ level, address, pin }: { level: number; address: string; pin?: { lat: number; lng: number } }) {
  const s = useStore()
  const [q, setQ] = React.useState('')
  const ql = q.trim().toLowerCase()
  const ls = (s.leads || []).filter((l) => OPEN(stepOf(s, l)))
  const hits = (ql ? ls.filter((l) => `${l.name} ${l.company || ''}`.toLowerCase().includes(ql)) : ls).slice(0, 40)
  const exact = ls.some((l) => same(l.name, q) || same(l.company, q))
  const short = address.split(',')[0]
  const pick = (id: string) => { s.close(); addProject(id, { address, pin }) }
  const fresh = (name: string, note?: string) => { s.close(); addLeads([{ name, kind: 'new', owner: meOf(s.role), source: 'Seen driving by', note, projects: [{ address, pin }] }]) }
  return (
    <Modal level={level} size="sm" onClose={s.close} title="Whose project is it?" header={<FormHead k="leadpick" title="Whose project is it?" kicker={address} />} bodyClass="px-6 py-5 max-sm:px-4">
      <TextInput data-autofocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="The builder or GC" aria-label="The builder or GC" data-lead-pick-q />
      <div className="mt-2 max-h-[45vh] overflow-y-auto rounded-xl border border-line bg-pure" data-lead-pick-list>
        {q.trim() && !exact && (
          <button type="button" onClick={() => fresh(q.trim())} className="flex min-h-11 w-full items-center gap-2 border-b border-line-2 px-4 py-2 text-left text-[0.9375rem] font-medium text-brand-700 hover:bg-wash/60" data-lead-pick-new><Plus className="h-4 w-4" />New lead: {q.trim()}</button>
        )}
        {hits.map((l) => (
          <button key={l.id} type="button" onClick={() => pick(l.id)} className="flex min-h-11 w-full items-center gap-3 border-b border-line-2 px-4 py-2 text-left last:border-b-0 hover:bg-wash/60" data-lead-pick={l.id}>
            <span className="min-w-0 flex-1 break-words text-[0.9375rem] text-ink"><span className="font-medium">{l.name}</span>{l.company && l.company !== l.name && <span className="text-muted"> · {l.company}</span>}</span>
            {(l.projects || []).length > 0 && <span className="shrink-0 text-[0.8125rem] text-muted">{l.projects!.length} {l.projects!.length === 1 ? 'project' : 'projects'}</span>}
          </button>
        ))}
        {!hits.length && !q.trim() && <div className="px-4 py-5 text-center text-[0.9375rem] text-muted">No leads yet. Type the builder’s name.</div>}
      </div>
      <button type="button" onClick={() => fresh(`Builder at ${short}`, 'Find out who’s building it.')} className="mt-2 w-full rounded-xl px-4 py-2.5 text-center text-[0.875rem] font-medium text-ink-2 hover:bg-wash" data-lead-pick-unknown>Don’t know yet</button>
    </Modal>
  )
}

/** (Dec 23) this week's goals: new calls, visits, follow-ups — yours */
export function LeadGoalModal({ level }: { level: number }) {
  const s = useStore()
  const me = meOf(s.role)
  const g0 = goalsOf(s, me)
  const [g, setG] = React.useState({ calls: String(g0.calls), visits: String(g0.visits), follows: String(g0.follows) })
  const num = (v: string) => Math.max(0, Math.min(200, parseInt(v, 10) || 0))
  const save = () => {
    const v: LeadGoals = { calls: num(g.calls), visits: num(g.visits), follows: num(g.follows) }
    s.commit((st) => { st.rules.leadGoals = { ...(st.rules.leadGoals || {}), [me]: v } }, 'Goals saved', { undo: false, sub: `${v.calls} new calls, ${v.visits} ${v.visits === 1 ? 'visit' : 'visits'}, ${v.follows} follow-ups a week.` })
    s.close()
  }
  const row = (k: keyof typeof g, label: string, sub: string) => (
    <label className="flex items-center gap-3 px-4 py-3">
      <span className="min-w-0 flex-1"><span className="block text-[0.9375rem] font-medium text-ink">{label}</span><span className="block text-[0.8125rem] text-muted">{sub}</span></span>
      <TextInput type="number" inputMode="numeric" value={g[k]} onChange={(e) => setG((x) => ({ ...x, [k]: e.target.value }))} aria-label={label} className="h-11 w-20 text-center text-[1.0625rem]" data-lead-goal={k} />
    </label>
  )
  return (
    <Modal level={level} size="sm" onClose={s.close} title="Your goals each week" header={<FormHead k="leadgoal" title="Your goals each week" />} bodyClass="px-6 py-5 max-sm:px-4" footer={<Button className="ml-auto" variant="primary" onClick={save} data-lead-goal-save>Save</Button>}>
      <div className="divide-y divide-line-2 rounded-xl border border-line bg-pure">
        {row('calls', 'New calls', 'Someone never reached before')}
        {row('visits', 'Visits', 'A client we work with, or someone new')}
        {row('follows', 'Follow-ups', 'Leads already reached')}
      </div>
    </Modal>
  )
}
