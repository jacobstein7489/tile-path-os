/* (Dec 22, Jacob: "Leads… the way I explained to you": a list too, not just a map; bring in the leads we have; a goal —
 * reaching out to so many existing and new customers; who to contact, who was contacted and what they said — for David
 * and a sales manager too.) One list, one line each: who, where it's up to, the next follow-up, who has it. Tap one: its
 * window — call or email them, what they said (one tap: it's in its history and the next follow-up is set, a to-do on
 * its owner's Today), and Start an estimate when they want a price.
 *   (Dec 23, 21:35, Jacob: "3 calls a week new / 1 visit a week existing/new / 3 follow ups existing potential leads…
 *   You don't have like a pipeline… It still says late… I don't need this"; 21:37: "add multiple projects… which project
 *   you drive around… which project belongs to who") On top: this week's three goals, each counted from one tap on a
 *   lead (Called, Visited — a call to someone never reached before is a new call, after that a follow-up). Under them
 *   the pipeline: the steps in order, how many leads at each and what their estimates come to; the list by step. A lead
 *   has its projects (job sites), each where it is and where it's up to — pins on the map. Late is a thin red line. */
import { askDelete } from '@/tileos/components/ui/sure'
import * as React from 'react'
import { Phone, Mail, Plus, Upload, Users, Check, FileText, Footprints, PhoneOutgoing, MapPin, Navigation, MoreHorizontal, Pencil, Trash2, FileUp, ChevronDown, MessageCircle, Calculator, Send, CircleCheckBig, PauseCircle } from 'lucide-react'
import { useStore, meOf, newTask, closeTasks, toTrash, type Store } from '@/tileos/store'
import { Button, Avatar, TextInput, TextArea } from '@/tileos/components/ui/core'
import { Modal, Menu, MenuItem } from '@/tileos/components/ui/overlay'
import { BC, type BubbleColor } from '@/tileos/components/ui/page'
import { SearchSelect } from '@/tileos/components/ui/select'
import { cn } from '@/tileos/lib/utils'
import { TODAY, addDays, md, dow, labelFromIso } from '@/tileos/lib/today'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import { LEAD_STEPS, ANSWERS, PROJ_STEPS, GOALS0, stepLabel, projStepLabel, stepFromStage, type Lead, type LeadStep, type LeadProject, type ProjStep, type LeadGoals } from '@/tileos/data/leads'
import { STAGE_LABEL } from '@/tileos/data/model'
import { curRev, revTotal } from '@/tileos/data/estimates'
import { mapsRoute } from '@/tileos/lib/route'
import { insidePeople } from './steps-ui'

const S = () => useStore.getState()
const nid = (p = 'ld') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)
const monday = (iso: string) => addDays(iso, -((dow(iso) + 6) % 7))
/** an answer or a touch already in its history: they were reached before */
const REACHED = /^(Reached|Interested|Call back|No answer|Wants a price|Not now|Called|Visited|Followed up)/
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
const OPEN = (k: LeadStep) => k !== 'won' && k !== 'no'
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
/** what the page says on top, in words: how many to reach, talking, estimates out */
export function leadsWords(s: Pick<Store, 'jobs' | 'leads'>): string {
  const ls = s.leads || []
  if (!ls.length) return 'Who to reach, who was reached and what they said'
  const n = (k: LeadStep) => ls.filter((l) => stepOf(s, l) === k).length
  const parts = [n('reach') && `${n('reach')} to reach`, (n('reached') + n('talking')) && `${n('reached') + n('talking')} talking`, n('price') && `${n('price')} being priced`, n('sent') && `${n('sent')} ${n('sent') === 1 ? 'estimate' : 'estimates'} out`, n('won') && `${n('won')} won`].filter(Boolean)
  return parts.join(' · ') || 'Nothing open'
}
/** its follow-up to-do: on its owner's Today on its day (one at a time — the old one goes) */
function followUp(st: Store, l: Lead, day?: string) {
  if (l.taskId) closeTasks(st, [l.taskId], 'Followed up')
  l.taskId = undefined
  l.next = day
  if (!day || ['won', 'no'].includes(l.step)) { l.next = undefined; return }
  const who = l.owner || meOf(st.role)
  const t = newTask(st, { jobId: '', title: `Follow up with ${l.name}${l.company && l.company !== l.name ? ` (${l.company})` : ''}`, type: 'Pricing', owner: who, for: ['owner'], due: day <= TODAY ? 'Today' : labelFromIso(day), lead: l.id } as any)
  l.taskId = t.id
}
type NewLead = Omit<Lead, 'id' | 'log' | 'made' | 'step' | 'projects'> & { projects?: (string | { address: string; pin?: { lat: number; lng: number } })[] }
const ten = (p?: string) => (p || '').replace(/\D/g, '').slice(-10)
const same = (a?: string, b?: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase()
/** on Leads already: the same phone, or the same name (and company) */
const already = (ls: Lead[], x: { name: string; company?: string; phone?: string }) => ls.some((l) => (ten(x.phone).length === 10 && ten(l.phone) === ten(x.phone)) || (same(l.name, x.name) && (!x.company || !l.company || same(l.company, x.company))))
export function addLeads(list: NewLead[], msg?: string) {
  if (!list.length) return
  let added = 0
  const fresh = list.filter((x, i) => !already(S().leads || [], x) && !list.slice(0, i).some((y) => same(y.name, x.name) && same(y.company || '', x.company || '')))
  const had = list.length - fresh.length
  S().commit((st) => {
    if (!st.leads) (st as any).leads = []
    const me = meOf(st.role)
    fresh.forEach((x) => {
      const projects: LeadProject[] = (x.projects || []).map((a) => (typeof a === 'string' ? { address: a.trim() } : { ...a, address: a.address.trim() })).filter((a) => !!a.address).map((a) => ({ id: nid('lp'), ...a, step: 'new' as const, by: me, made: TODAY }))
      st.leads.push({ ...x, projects: projects.length ? projects : undefined, id: nid(), step: 'reach', made: TODAY, log: [{ date: TODAY, who: me, what: 'Added' }] } as Lead)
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
/** (Dec 23) a call or a visit, one tap: in its history, and what this week's goals count. A call to someone never
 *  reached before is a new call; after that, a follow-up */
export function touchLead(id: string, kind: 'call' | 'visit') {
  const l0 = (S().leads || []).find((x) => x.id === id)
  if (!l0) return
  const first = !l0.log.some((g) => !!g.kind || REACHED.test(g.what))
  const goal: keyof LeadGoals = kind === 'visit' ? 'visits' : first ? 'calls' : 'follows'
  S().commit((st) => {
    const l = st.leads.find((x) => x.id === id)
    if (!l) return
    l.log.push({ date: TODAY, who: meOf(st.role), what: kind === 'visit' ? 'Visited' : first ? 'Called' : 'Followed up', kind, first })
    if (l.step === 'reach') l.step = 'reached'
    /* nothing set after today: the next follow-up, so it isn't forgotten */
    if (!l.next || l.next <= TODAY) followUp(st, l, addDays(TODAY, kind === 'visit' ? 7 : 3))
  }, kind === 'visit' ? 'Visit saved' : 'Call saved', { sub: goalWords(goal) || undefined, tone: 'done' })
}
export function answerLead(id: string, key: string) {
  const a = ANSWERS.find((x) => x.key === key)
  if (!a) return
  S().commit((st) => {
    const l = st.leads.find((x) => x.id === id)
    if (!l) return
    const me = meOf(st.role)
    l.step = a.step
    /* (Dec 23) said right after a call or a visit just saved: its answer; else the answer is the call */
    const last = l.log[l.log.length - 1]
    if (last && last.kind && last.date === TODAY && last.who === me && !/ · /.test(last.what)) last.what = `${last.what} · ${a.label}`
    else { const first = !l.log.some((g) => !!g.kind || REACHED.test(g.what)); l.log.push({ date: TODAY, who: me, what: a.label, kind: 'call', first }) }
    followUp(st, l, a.days ? addDays(TODAY, a.days) : undefined)
  }, a.label, { sub: a.days ? `Follow up ${labelFromIso(addDays(TODAY, a.days))}. It’s on ${((n?: string) => (n ? `${n}’s` : 'their'))(PEOPLE[S().leads.find((x) => x.id === id)?.owner || meOf(S().role)]?.short)} Today then.` : undefined })
}
function setLead(id: string, patch: Partial<Lead>, msg = 'Saved', logWhat?: string) {
  S().commit((st) => {
    const l = st.leads.find((x) => x.id === id)
    if (!l) return
    /* (Dec 31) another name: its to-do says the new one */
    const old = l.name
    Object.assign(l, patch)
    if (l.name !== old) st.tasks.forEach((t) => { if (t.lead === id && t.state !== 'done') t.title = t.title.replace(old, l.name) })
    if (logWhat) l.log.push({ date: TODAY, who: meOf(st.role), what: logWhat })
    if ('next' in patch || 'owner' in patch) followUp(st, l, l.next)
  }, msg, { undo: false })
}
/** (Dec 23) a project of a lead's: added, changed, taken off */
export function addProject(leadId: string, p: { address: string; name?: string; pin?: { lat: number; lng: number }; note?: string }) {
  const a = p.address.trim()
  if (!a) return
  S().commit((st) => {
    const l = st.leads.find((x) => x.id === leadId)
    if (!l) return
    ;(l.projects ||= []).push({ id: nid('lp'), address: a, name: p.name?.trim() || undefined, pin: p.pin, note: p.note, step: 'new', by: meOf(st.role), made: TODAY })
    l.log.push({ date: TODAY, who: meOf(st.role), what: `Project added · ${p.name?.trim() || a}` })
  }, `Project added to ${S().leads.find((x) => x.id === leadId)?.name || 'the lead'}`, { tone: 'done' })
}
export function setProject(leadId: string, pid: string, patch: Partial<LeadProject>, msg?: string) {
  S().commit((st) => {
    const p = st.leads.find((x) => x.id === leadId)?.projects?.find((y) => y.id === pid)
    if (p) Object.assign(p, patch)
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
/** the pipeline's steps, in order, each its own color (Not now off to the side) */
const PIPE: { key: LeadStep; color: BubbleColor; icon: React.ReactNode }[] = [
  { key: 'reach', color: 'indigo', icon: <PhoneOutgoing /> }, { key: 'reached', color: 'blue', icon: <MessageCircle /> }, { key: 'talking', color: 'teal', icon: <Users /> },
  { key: 'price', color: 'amber', icon: <Calculator /> }, { key: 'sent', color: 'violet', icon: <Send /> }, { key: 'won', color: 'green', icon: <CircleCheckBig /> }, { key: 'no', color: 'slate', icon: <PauseCircle /> },
]
/** (Dec 23, Jacob: "You don't have like a pipeline") the cycle on top: one step after the next, how many leads at each and
 *  what their estimates come to — tap one to see just those (again: all open) */
export function LeadPipeline({ step, setStep }: { step: LeadStep | 'open'; setStep: (k: LeadStep | 'open') => void }) {
  const s = useStore()
  const ls = s.leads || []
  return (
    /* (Dec 25, the audit) the same strip of boxes as every page's — thin joints, each step's little color on its icon (no
       arrows); Not now, out of the flow, a wider joint before it */
    /* a phone: all seven in sight, four and three, the same as Projects' */
    <div className="no-scrollbar flex items-stretch gap-px overflow-x-auto rounded-[0.875rem] border border-line bg-line max-sm:grid max-sm:grid-cols-4 max-sm:overflow-hidden max-sm:[&>*:last-child]:col-span-2" role="tablist" data-lead-pipeline data-bubbles>
      {PIPE.map((x, i) => {
        const list = ls.filter((l) => stepOf(s, l) === x.key)
        const worth = list.reduce((n, l) => n + leadWorth(s, l), 0)
        const on = step === x.key
        const c = BC[x.color]
        const label = LEAD_STEPS.find((y) => y.key === x.key)!.label
        return (
          <React.Fragment key={x.key}>
            <button
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setStep(on ? 'open' : x.key)}
              className={cn('relative flex min-h-[3.5rem] min-w-[7.5rem] flex-1 basis-0 flex-col justify-center bg-white px-3 py-2 text-left transition-colors max-sm:min-w-0 max-sm:px-2', !on && 'hover:bg-[#cdc7bc]', x.key === 'no' && i > 0 && 'sm:ml-[0.1875rem]')}
              style={on ? { background: c.tint, boxShadow: `inset 0 -2px 0 ${c.solid}` } : undefined}
              data-bubble={x.key}
            >
              <span className="absolute right-2.5 top-2.5 flex h-4 w-4 items-center justify-center max-sm:hidden [&_svg]:h-[0.875rem] [&_svg]:w-[0.875rem]" style={{ color: c.solid, opacity: on ? 1 : 0.85 }} aria-hidden>{x.icon}</span>
              <span className="flex items-baseline gap-x-2 whitespace-nowrap max-sm:flex-wrap">
                <span className={cn('display-num text-[1.375rem] font-bold leading-6 max-sm:text-[1.1875rem]', x.key === 'no' && !on ? 'text-muted' : 'text-ink')} style={on ? { color: c.solid } : undefined} data-bubble-count>{list.length}</span>
                {worth > 0 && <span className="text-[0.8125rem] font-semibold tnum text-ink-2 max-sm:text-[0.75rem]" data-pipe-worth>{kMoney(worth)}</span>}
              </span>
              <span className="mt-0.5 whitespace-nowrap text-[0.75rem] font-medium leading-4 text-ink-2 max-sm:whitespace-normal">{label}</span>
            </button>
          </React.Fragment>
        )
      })}
    </div>
  )
}
/** (Dec 23, Jacob's goals: "3 calls a week new / 1 visit a week existing/new / 3 follow ups existing potential leads")
 *  this week's three goals, each with how far it is — yours */
export function LeadGoalsBar() {
  const s = useStore()
  const me = meOf(s.role)
  const goals = goalsOf(s, me)
  const done = weekDone(s.leads || [], me)
  const items: [keyof LeadGoals, string][] = [['calls', 'New calls'], ['visits', 'Visits'], ['follows', 'Follow-ups']]
  const sum = (o: LeadGoals) => o.calls + o.visits + o.follows
  return (
    <section className="flex items-center gap-5 rounded-[0.875rem] border border-line bg-pure px-4 py-3 max-sm:flex-col max-sm:items-stretch max-sm:gap-2.5 max-sm:px-3.5" data-lead-goals data-leads-goal={`${sum(done)}/${sum(goals)}`}>
      <div className="flex shrink-0 items-baseline justify-between gap-3 sm:w-[7rem] sm:flex-col sm:items-start sm:gap-0.5">
        <span className="text-[0.9375rem] font-semibold leading-5 text-ink">This week</span>
        <button type="button" onClick={() => s.open({ t: 'leadgoal' })} className="text-[0.8125rem] font-medium text-brand-700 hover:underline" data-leads-goal-edit>Change goals</button>
      </div>
      <div className="grid min-w-0 flex-1 grid-cols-3 gap-5 max-sm:gap-3">
        {items.map(([k, label]) => {
          const n = done[k]
          const g = goals[k]
          const met = g > 0 && n >= g
          return (
            <div key={k} className="min-w-0" data-goal={k} data-goal-n={`${n}/${g}`}>
              <div className="flex items-baseline justify-between gap-2 max-sm:flex-col max-sm:gap-0">
                <span className="text-[0.8125rem] font-medium leading-5 text-ink-2">{label}</span>
                <span className="whitespace-nowrap text-[0.875rem] leading-5 tnum"><b className={cn('font-semibold', met ? 'text-ok-700' : 'text-ink')}>{n}</b><span className="text-muted"> of {g}</span>{met && <Check className="ml-1 inline h-3.5 w-3.5 text-ok-600" strokeWidth={3} aria-label="Done" />}</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-wash-2" aria-hidden>
                <div className={cn('h-full rounded-full transition-[width] duration-500', met ? 'bg-ok-600' : 'bg-brand-600')} style={{ width: `${g ? Math.min(100, (n / g) * 100) : 0}%` }} />
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
/** the list: one line each — who, its projects, the next follow-up, who has it. All open: by step, in the pipeline's
 *  order (each step's name, how many, what they come to) */
export function LeadsListPane({ step }: { step: LeadStep | 'open' }) {
  const s = useStore()
  const leads = s.leads || []
  if (!leads.length) return (
    <div className="rounded-[1rem] border border-line bg-pure px-6 py-10 text-center" data-leads-empty>
      <div className="text-[1.0625rem] font-semibold text-ink">No leads yet</div>
      <div className="mt-1 text-[0.9375rem] text-muted">Bring in the list you have, add our clients to reach again, or add one.</div>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Button icon={<Upload />} onClick={() => s.open({ t: 'leadimport' })}>Bring in a list</Button>
        <Button icon={<Users />} onClick={() => s.open({ t: 'leadimport', clients: true })}>Our clients</Button>
        <Button variant="primary" icon={<Plus />} onClick={() => s.open({ t: 'leadnew' })}>Add a lead</Button>
      </div>
    </div>
  )
  /* late first (its follow-up gone by), then by the day to follow up, then the rest by name */
  const order = (a: Lead, b: Lead) => (a.next || '9999').localeCompare(b.next || '9999') || a.name.localeCompare(b.name)
  const groups = (step === 'open' ? PIPE.filter((x) => OPEN(x.key)).map((x) => x.key) : [step])
    .map((k) => ({ k, list: leads.filter((l) => stepOf(s, l) === k).sort(order) }))
    .filter((g) => g.list.length || step !== 'open')
  const byStep = step === 'open'
  return (
    <div className="@container overflow-hidden rounded-[1rem] border border-line bg-pure" data-leads-list>
      {groups.every((g) => !g.list.length) ? <div className="px-6 py-8 text-center text-[0.9375rem] text-muted">Nothing here.</div> : groups.map((g) => (
        <section key={g.k} data-lead-group={g.k}>
          {byStep && (
            <div className="flex items-baseline gap-2 border-t border-line-2 bg-wash/60 px-4 py-1.5 first:border-t-0 sm:px-5" data-lead-group-head>
              <span className="text-[0.8125rem] font-semibold text-ink-2">{stepLabel(g.k)}</span>
              <span className="text-[0.8125rem] font-semibold tnum text-faint">{g.list.length}</span>
              {(() => { const w = g.list.reduce((n, l) => n + leadWorth(s, l), 0); return w ? <span className="ml-auto text-[0.8125rem] tnum text-muted">{kMoney(w)}</span> : null })()}
            </div>
          )}
          {g.list.map((l) => <LeadRow key={l.id} l={l} byStep={byStep} />)}
        </section>
      ))}
    </div>
  )
}
function LeadRow({ l, byStep }: { l: Lead; byStep: boolean }) {
  const s = useStore()
  const k = stepOf(s, l)
  const late = !!l.next && l.next < TODAY && OPEN(k)
  /* (Dec 23, Jacob: "It still says late… I don't need this"; Dec 24: "all these red lines, I don't like") late: nothing
     on the line — it's first in its step; its window says when */
  const when = OPEN(k) && l.next && !late ? (l.next === TODAY ? 'Today' : labelFromIso(l.next)) : ''
  const np = (l.projects || []).length
  return (
    <button type="button" onClick={() => s.open({ t: 'lead', id: l.id })} className={cn('row-hover relative grid min-h-[3.25rem] w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-t border-line-2 px-4 py-2 text-left sm:px-5', byStep ? 'sm:grid-cols-[minmax(0,1fr)_6.5rem_5.5rem_1.75rem]' : 'sm:grid-cols-[minmax(0,1fr)_7.5rem_5.5rem_1.75rem]')} data-lead={l.id} {...(late ? { 'data-lead-late': '' } : {})}>
      {/* (Dec 25, Jacob: "these little icons… it's cut off, some of them") the name whole, and under it its company — each
          one wraps if it must, never cut off in the middle of a word */}
      <span className="min-w-0 py-0.5" data-lead-name>
        <span className="block break-words text-[0.9375rem] font-medium leading-snug text-ink">{l.name}</span>
        {((l.company && l.company !== l.name) || l.kind === 'client') && <span className="block break-words text-[0.8125rem] leading-snug text-muted">{[l.company && l.company !== l.name ? l.company : '', l.kind === 'client' ? 'our client' : ''].filter(Boolean).join(' · ')}</span>}
      </span>
      {/* by step: its projects in that column; one step picked: the step (the same as its group would say) */}
      {byStep
        ? <span className="whitespace-nowrap text-[0.8125rem] text-muted max-sm:hidden" data-lead-projects={np}>{np ? `${np} ${np === 1 ? 'project' : 'projects'}` : ''}</span>
        : <span className="whitespace-nowrap text-[0.875rem] text-ink-2 max-sm:hidden" data-lead-step>{stepLabel(k)}</span>}
      <span className="text-right text-[0.8125rem] tnum text-muted" data-lead-when>{when}</span>
      <span className="flex justify-end max-sm:hidden">{l.owner && PEOPLE[l.owner] && <Avatar who={l.owner} size={24} />}</span>
    </button>
  )
}

/** what goes with a lead, in the warning */
function goesToo(s: Store, l: Lead): string {
  const w = [l.next && 'follow-up', (l.projects || []).length === 1 ? 'project' : (l.projects || []).length ? 'projects' : ''].filter(Boolean)
  return `${l.jobId && s.jobs[l.jobId] ? 'Its estimate stays. ' : w.length ? `Its ${w.join(' and its ')} ${w.length > 1 || w[0] === 'projects' ? 'go' : 'goes'} too. ` : ''}You can put it back for 30 days.`
}
/** one lead: call or email, a call or a visit (one tap — this week's goals count them), what they said, its projects,
 *  where it's up to, who has it, its history */
export function LeadModal({ id, level }: { id: string; level: number }) {
  const s = useStore()
  const l = (s.leads || []).find((x) => x.id === id)
  const [note, setNote] = React.useState('')
  if (!l) return null
  const people = insidePeople(s)
  const open = OPEN(stepOf(s, l))
  return (
    <Modal level={level} size="md" onClose={s.close} title={l.name} sub={[l.company && l.company !== l.name ? l.company : '', l.kind === 'client' ? 'Our client' : 'New', l.phone || '', l.source || ''].filter(Boolean).join(' · ')}
      footer={
        <>
          <Button variant="ghost" className="mr-auto text-bad-600" icon={<Trash2 />} onClick={() => askDelete(`Delete ${l.name}?`, () => deleteLead(l.id), goesToo(s, l))} data-lead-delete>Delete</Button>
          <Button icon={<Pencil />} onClick={() => s.open({ t: 'leadnew', id: l.id })} data-lead-edit>Edit</Button>
        </>
      }>
      <div className="flex flex-col gap-4" data-lead-window={l.id}>
        <div className="grid grid-cols-2 gap-2">
          {l.phone ? <a href={`tel:${l.phone}`} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-brand-600 text-[1rem] font-semibold text-white"><Phone className="h-[1.125rem] w-[1.125rem]" />Call</a> : <span className="inline-flex h-12 items-center justify-center rounded-xl bg-wash text-[0.9375rem] text-muted">No phone</span>}
          {l.email ? <a href={`mailto:${l.email}`} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-wash-2 text-[1rem] font-semibold text-ink"><Mail className="h-[1.125rem] w-[1.125rem]" />Email</a> : <span className="inline-flex h-12 items-center justify-center rounded-xl bg-wash text-[0.9375rem] text-muted">No email</span>}
        </div>
        {/* (Dec 23) a call or a visit: one tap — in its history, and this week's goals count it */}
        {open && (
          <div>
            <div className="mb-2 text-[0.875rem] font-semibold text-ink">Reached them?</div>
            <div className="grid grid-cols-2 gap-2" data-lead-touch>
              <button type="button" onClick={() => touchLead(l.id, 'call')} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-pure text-[0.9375rem] font-semibold text-ink shadow-[0_1px_2px_rgba(28,27,24,.06),0_0_0_1px_rgba(28,27,24,.08)] transition hover:bg-wash" data-lead-touch-call><PhoneOutgoing className="h-4 w-4 text-muted" />Called</button>
              <button type="button" onClick={() => touchLead(l.id, 'visit')} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-pure text-[0.9375rem] font-semibold text-ink shadow-[0_1px_2px_rgba(28,27,24,.06),0_0_0_1px_rgba(28,27,24,.08)] transition hover:bg-wash" data-lead-touch-visit><Footprints className="h-4 w-4 text-muted" />Visited</button>
            </div>
          </div>
        )}
        {/* what they said: one tap — in its history, where it's up to, the next follow-up */}
        {open && (
          <div>
            <div className="mb-2 text-[0.875rem] font-semibold text-ink">What did they say?</div>
            {/* (Dec 23) small, in one row (two on a phone) — the window stays short */}
            <div className="flex flex-wrap gap-2" data-lead-answers>
              {ANSWERS.map((a) => <button key={a.key} type="button" onClick={() => answerLead(l.id, a.key)} className="h-10 rounded-full bg-pure px-4 text-[0.9375rem] font-semibold text-ink shadow-[0_1px_2px_rgba(28,27,24,.06),0_0_0_1px_rgba(28,27,24,.08)] transition hover:bg-wash" data-lead-answer={a.key}>{a.label}</button>)}
            </div>
          </div>
        )}
        <LeadProjects l={l} />
        <div className="divide-y divide-line-2 rounded-xl border border-line bg-pure">
          <div className="flex items-center gap-3 px-4 py-2.5">
            <span className="w-24 shrink-0 text-[0.9375rem] text-muted">Where</span>
            {l.jobId && s.jobs[l.jobId] ? <span className="text-[0.9375rem] text-ink" data-lead-where>{stepLabel(stepOf(s, l))} <span className="text-muted">· goes with its estimate</span></span>
              : <SearchSelect value={l.step} onChange={(v) => setLead(l.id, { step: v as LeadStep }, stepLabel(v as LeadStep), stepLabel(v as LeadStep))} search={false} width={260} label="Where it’s up to" options={LEAD_STEPS.filter((x) => x.key !== 'sent').map((x) => ({ key: x.key, label: x.label }))} />}
          </div>
          <div className="flex items-center gap-3 px-4 py-2.5">
            <span className="w-24 shrink-0 text-[0.9375rem] text-muted">Who has it</span>
            <SearchSelect value={l.owner || ''} onChange={(v) => setLead(l.id, { owner: v as PersonKey })} search={false} width={260} label="Who has it" placeholder="Pick who" options={people.map((p) => ({ key: p, label: PEOPLE[p]?.name || p }))} />
          </div>
          <div className="flex items-center gap-3 px-4 py-2.5">
            <span className="w-24 shrink-0 text-[0.9375rem] text-muted">Follow up</span>
            <SearchSelect value={l.next || ''} onChange={(v) => setLead(l.id, { next: v || undefined }, v ? `Follow up ${labelFromIso(v)}` : 'No follow-up')} search={false} width={260} label="Follow up" placeholder="No day"
              options={[{ key: '', label: 'No day' }, ...[0, 1, 2, 3, 7, 14].map((n) => ({ key: addDays(TODAY, n), label: n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === 7 ? 'In a week' : n === 14 ? 'In two weeks' : `${labelFromIso(addDays(TODAY, n))}` }))]} />
          </div>
        </div>
        {/* (Dec 23) the cycle: its estimate — where it is, one tap to it; or Start one (the lead follows it from then on) */}
        {l.jobId && s.jobs[l.jobId] ? (
          <button type="button" onClick={() => s.open({ t: 'job', id: l.jobId! })} className="flex min-h-12 items-center gap-3 rounded-xl border border-line bg-pure px-4 py-2 text-left hover:border-[#d1cbc0]" data-lead-job={l.jobId}>
            <FileText className="h-[1.125rem] w-[1.125rem] shrink-0 text-muted" />
            <span className="min-w-0 flex-1"><span className="block truncate text-[0.9375rem] font-medium text-ink">{s.jobs[l.jobId].name}</span><span className="block text-[0.8125rem] text-muted">{STAGE_LABEL[s.jobs[l.jobId].stage] || s.jobs[l.jobId].stage}</span></span>
            <span className="text-[0.875rem] font-semibold text-brand-700">Open</span>
          </button>
        ) : ['talking', 'price'].includes(stepOf(s, l)) && <Button variant="primary" icon={<FileText />} onClick={() => s.swap({ t: 'newreq', name: l.company || l.name, address: l.projects?.[0]?.address || l.address || '', est: true, lead: l.id })} data-lead-estimate>Start an estimate</Button>}
        {l.note && <p className="whitespace-pre-line rounded-xl bg-wash px-4 py-3 text-[0.9375rem] leading-snug text-ink-2" data-lead-note-text>{l.note}</p>}
        <div className="flex gap-2">
          <TextInput value={note} onChange={(e) => setNote(e.target.value)} placeholder="A note (what they said, when to call)" className="h-11 flex-1" data-lead-note />
          <Button disabled={!note.trim()} onClick={() => { setLead(l.id, {}, 'Note added', note.trim()); setNote('') }}>Add</Button>
        </div>
        <div className="flex flex-col gap-1.5" data-lead-log>
          {[...l.log].reverse().map((g, i) => (
            <div key={i} className="flex items-baseline gap-3 text-[0.875rem]">
              <span className="w-14 shrink-0 text-muted tnum">{md(g.date)}</span>
              <span className="min-w-0 flex-1 text-ink-2">{g.what}</span>
              <span className="shrink-0 text-muted">{PEOPLE[g.who]?.short || ''}</span>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  )
}
/** (Dec 23, Jacob: "add multiple projects… which project you drive around… which project belongs to who") a lead's
 *  projects: each where it is, where it's up to, Directions; add one by its address or corner */
function LeadProjects({ l }: { l: Lead }) {
  const s = useStore()
  const [adding, setAdding] = React.useState(false)
  const [addr, setAddr] = React.useState('')
  const [name, setName] = React.useState('')
  const ps = l.projects || []
  const add = () => { if (!addr.trim()) return; addProject(l.id, { address: addr, name }); setAddr(''); setName(''); setAdding(false) }
  return (
    <div data-lead-projects-box>
      <div className="mb-2 flex items-baseline gap-2">
        <span className="text-[0.875rem] font-semibold text-ink">Projects</span>
        {ps.length > 0 && <span className="text-[0.8125rem] font-semibold tnum text-faint">{ps.length}</span>}
      </div>
      <div className="divide-y divide-line-2 rounded-xl border border-line bg-pure">
        {ps.map((p) => (
          <div key={p.id} className="flex min-h-12 items-start gap-3 px-4 py-2.5" data-lead-project={p.id}>
            <MapPin className="mt-[0.1875rem] h-4 w-4 shrink-0 text-faint" />
            <span className="min-w-0 flex-1 pt-px">
              <span className="block break-words text-[0.9375rem] leading-snug text-ink">{p.name || p.address}</span>
              {(p.name || p.note) && <span className="block break-words text-[0.8125rem] leading-snug text-muted">{[p.name ? p.address : '', p.note].filter(Boolean).join(' · ')}</span>}
            </span>
            {/* where it's up to: a small tag to tap (its words have the room, on a phone too) */}
            <SearchSelect value={p.step} onChange={(v) => setProject(l.id, p.id, { step: v as ProjStep }, projStepLabel(v as ProjStep))} search={false} width={200} label="Where it’s up to" options={PROJ_STEPS.map((x) => ({ key: x.key, label: x.label }))}
              trigger={<button type="button" aria-label="Where it’s up to" className="-my-0.5 inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-wash px-2.5 text-[0.8125rem] font-semibold text-ink-2 transition hover:bg-wash-2" data-lead-project-step>{projStepLabel(p.step)}<ChevronDown className="h-3.5 w-3.5 text-faint" /></button>} />
            <Menu align="end" width={210} trigger={<button type="button" aria-label="More" className="-my-1 -mr-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-wash" data-lead-project-more><MoreHorizontal className="h-4 w-4" /></button>}>
              <MenuItem icon={<Navigation className="h-4 w-4" />} onSelect={() => window.open(mapsRoute([p.pin ? `${p.pin.lat},${p.pin.lng}` : p.address]), '_blank', 'noopener')}>Directions</MenuItem>
              {!p.jobId && <MenuItem icon={<FileText className="h-4 w-4" />} onSelect={() => s.swap({ t: 'newreq', name: l.company || l.name, address: p.address, est: true, lead: l.id })}>Start an estimate</MenuItem>}
              <MenuItem danger icon={<Trash2 className="h-4 w-4" />} onSelect={() => askDelete('Delete this project?', () => removeProject(l.id, p.id), [p.name || p.address, `From ${l.company || l.name}`].filter(Boolean).join('. '))} data-lead-project-remove>Delete</MenuItem>
            </Menu>
          </div>
        ))}
        {adding ? (
          <div className="flex flex-col gap-2 px-3 py-3" data-lead-project-form>
            <TextInput data-autofocus value={addr} onChange={(e) => setAddr(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add() }} placeholder="Address or corner (Park Ave & Norwood, Long Branch)" aria-label="Address" data-lead-project-address />
            <div className="flex gap-2">
              <TextInput value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add() }} placeholder="Its name, if it has one" aria-label="Name" className="flex-1" />
              <Button variant="ghost" onClick={() => { setAdding(false); setAddr(''); setName('') }}>Cancel</Button>
              <Button variant="primary" disabled={!addr.trim()} onClick={add} data-lead-project-add>Add</Button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setAdding(true)} className="flex min-h-11 w-full items-center gap-2 px-4 py-2 text-left text-[0.9375rem] font-medium text-brand-700 hover:bg-wash/60" data-lead-project-new><Plus className="h-4 w-4" />Add a project</button>
        )}
      </div>
    </div>
  )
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
    <Modal level={level} size="sm" onClose={s.close} title="Whose project is it?" sub={address}>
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

/** one lead, by hand; and (Dec 31) the same window to change who it is */
export function LeadNewModal({ level, id }: { level: number; id?: string }) {
  const s = useStore()
  const was = id ? (s.leads || []).find((x) => x.id === id) : undefined
  const [f, setF] = React.useState({ name: was?.name || '', company: was?.company || '', phone: was?.phone || '', email: was?.email || '', address: '', note: '', kind: 'new' as 'new' | 'client' })
  const ok = !!f.name.trim(), or = (v: string) => v.trim() || undefined
  const add = () => { if (!ok) return; addLeads([{ name: f.name.trim(), company: or(f.company), phone: or(f.phone), email: or(f.email), note: or(f.note), kind: f.kind, owner: meOf(s.role), projects: f.address.trim() ? [f.address.trim()] : undefined }]); s.close() }
  const save = () => { if (!ok || !was) return; setLead(was.id, { name: f.name.trim(), company: or(f.company), phone: or(f.phone), email: or(f.email) }); s.close() }
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }))
  return (
    <Modal level={level} size="md" onClose={s.close} title={was ? 'Edit the lead' : 'Add a lead'} footer={<Button className="ml-auto" variant="primary" disabled={!ok} onClick={was ? save : add} data-lead-save>{was ? 'Save' : 'Add'}</Button>}>
      <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
        <TextInput data-autofocus value={f.name} onChange={set('name')} placeholder="Name" aria-label="Name" />
        <TextInput value={f.company} onChange={set('company')} placeholder="Company" aria-label="Company" />
        <TextInput value={f.phone} onChange={set('phone')} placeholder="Phone" aria-label="Phone" />
        <TextInput value={f.email} onChange={set('email')} placeholder="Email" aria-label="Email" />
        {!was && <TextInput value={f.address} onChange={set('address')} placeholder="The project's address (optional)" aria-label="Project address" className="col-span-2 max-sm:col-span-1" />}
      </div>
      {!was && <TextArea value={f.note} onChange={set('note')} placeholder="A note" className="mt-3" rows={2} />}
    </Modal>
  )
}

/** bring in the leads we have: paste the list or pick a file (a spreadsheet saved as CSV, with or without a row of
 *  column names — Name, Company, Phone, Email, Projects, Note, Owner), or our clients to reach again */
export function LeadImportModal({ level, clients: asClients }: { level: number; clients?: boolean }) {
  const s = useStore()
  const [text, setText] = React.useState('')
  const [file, setFile] = React.useState('')
  const [picked, setPicked] = React.useState<string[]>([])
  const [tab, setTab] = React.useState<'list' | 'clients'>(asClients ? 'clients' : 'list')
  const fileRef = React.useRef<HTMLInputElement>(null)
  const rows = parseLeads(text)
  const all = Object.values(s.clients || {}).filter((c) => !(s.leads || []).some((l) => l.clientId === c.id)).sort((a, b) => a.name.localeCompare(b.name))
  const team = insidePeople(s)
  const ownerOf = (name?: string): PersonKey | undefined => {
    if (!name) return undefined
    const n = name.trim().toLowerCase()
    const m = s.team.find((t) => `${t.first || ''} ${t.last || ''}`.trim().toLowerCase() === n || (t.first || '').toLowerCase() === n.split(' ')[0])
    if (m && team.includes(m.key as PersonKey)) return m.key as PersonKey
    return team.find((p) => (PEOPLE[p]?.name || '').toLowerCase() === n)
  }
  const go = () => {
    if (tab === 'list') addLeads(rows.map((r) => ({ name: r.name, company: r.company, phone: r.phone, email: r.email, note: r.note, projects: r.projects, kind: 'new' as const, owner: ownerOf(r.owner) || meOf(s.role), source: r.source || 'The list we had' })))
    else addLeads(all.filter((c) => picked.includes(c.id)).map((c) => ({ name: c.name, company: c.name, phone: (c as any).phone, email: (c as any).email, kind: 'client' as const, clientId: c.id, owner: meOf(s.role), source: 'Our client' })))
    s.close()
  }
  const readFile = (f?: File) => {
    if (!f) return
    void f.text().then((t) => { setText(t); setFile(f.name) })
  }
  const n = tab === 'list' ? rows.length : picked.length
  return (
    <Modal level={level} size="md" onClose={s.close} title="Bring in leads" footer={<Button className="ml-auto" variant="primary" disabled={!n} onClick={go} data-leads-import-go>{n ? `Add ${n}` : 'Add'}</Button>}>
      <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-[#e6e1d7] p-1" role="tablist">
        {(['list', 'clients'] as const).map((k) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn('h-9 rounded-lg text-[0.9375rem] font-semibold', tab === k ? 'bg-pure text-ink shadow-[0_1px_2px_rgba(0,0,0,.08)]' : 'text-ink-2')}>{k === 'list' ? 'A list' : 'Our clients'}</button>)}
      </div>
      {tab === 'list' ? (
        <>
          <input ref={fileRef} type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" className="hidden" onChange={(e) => readFile(e.target.files?.[0])} data-leads-file />
          <Button icon={<FileUp />} onClick={() => fileRef.current?.click()} className="mb-2 w-full justify-center" data-leads-file-pick>{file ? file : 'Pick a file (CSV)'}</Button>
          <TextArea value={text} onChange={(e) => { setText(e.target.value); setFile('') }} rows={7} placeholder={'Or paste the list, one a line. Like:\nDavid Klein, 732-555-0101, david@kleinbuild.com, Klein Builders'} data-leads-paste />
          <div className="mt-2 text-[0.875rem] text-muted" data-leads-import-says>{rows.length ? `${rows.length} to add: ${rows.slice(0, 3).map((r) => r.name).join(', ')}${rows.length > 3 ? ` and ${rows.length - 3} more` : ''}${rows.some((r) => r.projects?.length) ? ` · ${rows.reduce((k, r) => k + (r.projects?.length || 0), 0)} projects` : ''}` : 'Names, phones, emails and companies, in any order. A spreadsheet’s rows pasted work too.'}</div>
        </>
      ) : (
        <div className="max-h-[50vh] overflow-y-auto rounded-xl border border-line bg-pure" data-leads-clients>
          {all.length ? all.map((c) => { const on = picked.includes(c.id); return (
            <button key={c.id} type="button" onClick={() => setPicked((x) => (on ? x.filter((k) => k !== c.id) : [...x, c.id]))} className="flex w-full items-center gap-3 border-t border-line-2 px-4 py-2.5 text-left first:border-t-0 hover:bg-[#f7f5f1]" aria-pressed={on}>
              <span className={cn('inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2', on ? 'border-forest-700 bg-forest-700 text-white' : 'border-[#cfc8bc]')}>{on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}</span>
              <span className="min-w-0 flex-1 truncate text-[0.9375rem] text-ink">{c.name}</span>
            </button>) }) : <div className="px-4 py-6 text-center text-[0.9375rem] text-muted">Every client is on Leads already.</div>}
        </div>
      )}
    </Modal>
  )
}
/** a pasted list (or a CSV file) into leads. With a row of column names (Name, Company, Phone, Email, Projects, Note,
 *  Owner, Source): each by its column — Projects can be several, split by ";". Without: each line one — its phone, its
 *  email, the rest its name (and company, after a comma) */
type Pasted = { name: string; company?: string; phone?: string; email?: string; note?: string; projects?: string[]; owner?: string; source?: string }
/** one line of a CSV: cells split by commas (tabs, semicolons), "quoted, ones" kept whole */
function cellsOf(line: string, sep: string): string[] {
  const out: string[] = []
  let cur = ''
  let q = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (q) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++ }
      else if (ch === '"') q = false
      else cur += ch
    } else if (ch === '"' && !cur.trim()) { q = true; cur = '' }
    else if (ch === sep) { out.push(cur.trim()); cur = '' }
    else cur += ch
  }
  out.push(cur.trim())
  return out
}
/** the lines of a CSV — a quoted cell can go over a line break */
function linesOf(text: string): string[] {
  const out: string[] = []
  let cur = ''
  let q = false
  for (const ch of text.replace(/\r\n?/g, '\n')) {
    if (ch === '"') q = !q
    if (ch === '\n' && !q) { out.push(cur); cur = '' } else cur += ch
  }
  if (cur) out.push(cur)
  return out
}
const COLS: [keyof Pasted, RegExp][] = [['name', /^(name|contact|lead|who)$/i], ['company', /^(company|business|builder|gc)$/i], ['phone', /^(phone|cell|mobile|tel|number)$/i], ['email', /^(e-?mail)$/i], ['projects', /^(projects?|address(es)?|sites?|where)$/i], ['note', /^(notes?|what|comments?)$/i], ['owner', /^(owner|who has it|assignee|sales ?person)$/i], ['source', /^(source|from)$/i]]
export function parseLeads(text: string): Pasted[] {
  const lines = linesOf(text).filter((l) => l.trim())
  if (!lines.length) return []
  const sep = lines[0].includes('\t') ? '\t' : lines[0].includes(',') ? ',' : lines[0].includes(';') ? ';' : ','
  /* a row of column names: each by its column */
  const head = cellsOf(lines[0], sep)
  const at = COLS.map(([k, re]) => [k, head.findIndex((h) => re.test(h.trim()))] as const)
  /* a real table (a spreadsheet's file): its rows as many cells as its names — else a list typed or pasted, read line
     by line */
  const even = lines.slice(1).filter((l) => cellsOf(l, sep).length === head.length).length
  if (at.find(([k]) => k === 'name')![1] >= 0 && at.filter(([, i]) => i >= 0).length >= 2 && lines.length > 1 && even >= Math.ceil((lines.length - 1) / 2)) {
    return lines.slice(1).map((line): Pasted | null => {
      const c = cellsOf(line, sep)
      const v = (k: keyof Pasted) => { const i = at.find(([x]) => x === k)![1]; return i >= 0 ? (c[i] || '').trim() || undefined : undefined }
      const name = v('name') || v('company')
      if (!name) return null
      const projects = (v('projects') || '').split(/\s*[;|]\s*|\n/).map((p) => p.trim()).filter(Boolean)
      return { name, company: v('company') && v('company') !== name ? v('company') : undefined, phone: v('phone'), email: v('email'), note: v('note'), owner: v('owner'), source: v('source'), projects: projects.length ? projects : undefined }
    }).filter((x): x is Pasted => !!x)
  }
  return lines.map((line): Pasted | null => {
    const cells = line.split(/\t|,|;/).map((c) => c.trim()).filter(Boolean)
    if (!cells.length) return null
    const email = cells.find((c) => /\S+@\S+\.\S+/.test(c))
    const phone = cells.find((c) => c !== email && /(\d.*){7,}/.test(c) && /^[\d\s()+.-]+$/.test(c))
    const words = cells.filter((c) => c !== email && c !== phone)
    if (!words.length && !email && !phone) return null
    const name = words[0] || email || phone || ''
    if (/^(name|names|contact)$/i.test(name)) return null
    return { name, company: words[1], phone, email }
  }).filter((x): x is Pasted => !!x && !!x.name)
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
    <Modal level={level} size="sm" onClose={s.close} title="Your goals each week" footer={<Button className="ml-auto" variant="primary" onClick={save} data-lead-goal-save>Save</Button>}>
      <div className="divide-y divide-line-2 rounded-xl border border-line bg-pure">
        {row('calls', 'New calls', 'Someone never reached before')}
        {row('visits', 'Visits', 'A client we work with, or someone new')}
        {row('follows', 'Follow-ups', 'Leads already reached')}
      </div>
      <div className="mt-2 text-[0.8125rem] text-muted">On a lead: Called or Visited. A call to someone never reached before is a new call; after that, a follow-up.</div>
    </Modal>
  )
}
