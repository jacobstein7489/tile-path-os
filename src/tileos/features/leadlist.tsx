/* (Dec 22, Jacob: "Leads… the way I explained to you": a list too, not just a map; bring in the leads we have; a goal —
 * reaching out to so many existing and new customers; who to contact, who was contacted and what they said — for David
 * and a sales manager too.) One list, one line each: who, where it's up to, the next follow-up, who has it. Tap one: its
 * window — call or email them, what they said (one tap: it's in its history and the next follow-up is set, a to-do on
 * its owner's Today), and Start an estimate when they want a price. On top: this week's goal and how far it is. */
import * as React from 'react'
import { CalendarDays, Map as MapIcon, Phone, Mail, Plus, Upload, Users, Target, Check } from 'lucide-react'
import { useStore, meOf, newTask, closeTasks, NOW, type Store } from '@/tileos/store'
import { Button, Avatar, TextInput, TextArea } from '@/tileos/components/ui/core'
import { Modal } from '@/tileos/components/ui/overlay'
import { Page, Bubbles } from '@/tileos/components/ui/page'
import { SearchSelect } from '@/tileos/components/ui/select'
import { cn } from '@/tileos/lib/utils'
import { TODAY, addDays, md, dow, labelFromIso, daysBetween } from '@/tileos/lib/today'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import { LEAD_STEPS, ANSWERS, stepLabel, type Lead, type LeadStep } from '@/tileos/data/leads'
import { insidePeople } from './steps-ui'

const S = () => useStore.getState()
const nid = () => 'ld' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)
const monday = (iso: string) => addDays(iso, -((dow(iso) + 6) % 7))
/** this week's reaching out: a lead reached (any answer) since Monday, once each */
export function reachedThisWeek(leads: Lead[]): number {
  const from = monday(TODAY)
  return leads.filter((l) => l.log.some((g) => g.date >= from && /^(Reached|Interested|Call back|No answer|Wants a price|Not now)/.test(g.what))).length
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
export function addLeads(list: Omit<Lead, 'id' | 'log' | 'made' | 'step'>[], msg?: string) {
  if (!list.length) return
  S().commit((st) => {
    if (!st.leads) (st as any).leads = []
    const me = meOf(st.role)
    list.forEach((x) => { st.leads.push({ ...x, id: nid(), step: 'reach', made: TODAY, log: [{ date: TODAY, who: me, what: 'Added' }] }) })
  }, msg || (list.length === 1 ? `${list[0].name} is on Leads` : `${list.length} leads added`))
}
export function answerLead(id: string, key: string) {
  const a = ANSWERS.find((x) => x.key === key)
  if (!a) return
  S().commit((st) => {
    const l = st.leads.find((x) => x.id === id)
    if (!l) return
    l.step = a.step
    l.log.push({ date: TODAY, who: meOf(st.role), what: a.label })
    followUp(st, l, a.days ? addDays(TODAY, a.days) : undefined)
  }, a.label, { sub: a.days ? `Follow up ${labelFromIso(addDays(TODAY, a.days))}. It’s on ${((n?: string) => (n ? `${n}’s` : 'their'))(PEOPLE[S().leads.find((x) => x.id === id)?.owner || meOf(S().role)]?.short)} Today then.` : undefined })
}
function setLead(id: string, patch: Partial<Lead>, msg = 'Saved', logWhat?: string) {
  S().commit((st) => {
    const l = st.leads.find((x) => x.id === id)
    if (!l) return
    Object.assign(l, patch)
    if (logWhat) l.log.push({ date: TODAY, who: meOf(st.role), what: logWhat })
    if ('next' in patch || 'owner' in patch) followUp(st, l, l.next)
  }, msg, { undo: false })
}

/** the list page */
export function LeadsList({ onMap }: { onMap: () => void }) {
  const s = useStore()
  const leads = s.leads || []
  const [step, setStep] = React.useState<LeadStep | 'open'>('open')
  const count = (k: LeadStep | 'open') => leads.filter((l) => (k === 'open' ? !['won', 'no'].includes(l.step) : l.step === k)).length
  const shown = leads.filter((l) => (step === 'open' ? !['won', 'no'].includes(l.step) : l.step === step))
    .sort((a, b) => (a.next || '9999').localeCompare(b.next || '9999') || a.name.localeCompare(b.name))
  const goal = s.rules.leadGoal || 0
  const done = reachedThisWeek(leads)
  return (
    <Page
      title="Leads"
      sub="Who to reach, who was reached and what they said"
      actions={<>
        <Button size="sm" icon={<MapIcon />} onClick={onMap} data-leads-map>Map</Button>
        <Button size="sm" icon={<Upload />} onClick={() => s.open({ t: 'leadimport' } as any)} data-leads-import>Bring in</Button>
        <Button size="sm" variant="primary" icon={<Plus />} onClick={() => s.open({ t: 'leadnew' } as any)} data-leads-add>Add a lead</Button>
      </>}
      top={
        <div className="flex flex-col gap-3">
          <Bubbles items={[
            { key: 'open', label: 'Open', count: count('open'), icon: <Users />, color: 'blue', on: step === 'open', onClick: () => setStep('open') },
            { key: 'reach', label: 'To reach', count: count('reach'), icon: <Phone />, color: 'indigo', on: step === 'reach', onClick: () => setStep('reach') },
            { key: 'talking', label: 'Talking', count: count('talking'), icon: <Mail />, color: 'teal', on: step === 'talking', onClick: () => setStep('talking') },
            { key: 'price', label: 'Price request', short: 'Price', count: count('price'), icon: <Target />, color: 'amber', on: step === 'price', onClick: () => setStep('price') },
            { key: 'won', label: 'Won', count: count('won'), icon: <Check />, color: 'green', on: step === 'won', onClick: () => setStep('won') },
          ]} />
          {/* this week's goal: how many reached of how many */}
          <button type="button" onClick={() => s.open({ t: 'leadgoal' } as any)} className="flex min-w-0 items-center gap-3 rounded-[0.875rem] border border-line bg-white px-4 py-2.5 text-left transition hover:border-[#d1cbc0]" data-leads-goal={`${done}/${goal}`}>
            <span className="shrink-0 text-[0.9375rem] font-semibold text-ink">This week</span>
            {goal ? <>
              <span className="relative h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-wash-2" aria-hidden><span className="absolute inset-y-0 left-0 rounded-full bg-ok-600" style={{ width: `${Math.min(100, (done / goal) * 100)}%` }} /></span>
              <span className="shrink-0 text-[0.9375rem] tnum text-ink-2"><b className="text-ink">{done}</b> of {goal} reached</span>
            </> : <span className="min-w-0 flex-1 text-[0.9375rem] text-muted">{done ? `${done} reached. ` : ''}Set a goal: how many to reach each week</span>}
          </button>
        </div>
      }
    >
      {!leads.length ? (
        <div className="px-6 py-10 text-center" data-leads-empty>
          <div className="text-[1.0625rem] font-semibold text-ink">No leads yet</div>
          <div className="mt-1 text-[0.9375rem] text-muted">Bring in the list you have, add our clients to reach again, or add one.</div>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button icon={<Upload />} onClick={() => s.open({ t: 'leadimport' } as any)}>Bring in a list</Button>
            <Button icon={<Users />} onClick={() => s.open({ t: 'leadimport', clients: true } as any)}>Our clients</Button>
            <Button variant="primary" icon={<Plus />} onClick={() => s.open({ t: 'leadnew' } as any)}>Add a lead</Button>
          </div>
        </div>
      ) : !shown.length ? <div className="px-6 py-8 text-center text-[0.9375rem] text-muted">Nothing here.</div> : (
        <div data-leads-list>
          {shown.map((l) => {
            const late = !!l.next && l.next < TODAY
            const when = l.next ? (l.next === TODAY ? 'Today' : late ? 'Late' : labelFromIso(l.next)) : ''
            return (
              <button key={l.id} type="button" onClick={() => s.open({ t: 'lead', id: l.id } as any)} className="row-hover relative grid min-h-[3.25rem] w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-t border-line-2 px-4 py-2 text-left first:border-t-0 sm:grid-cols-[minmax(0,1fr)_9rem_6rem_2rem] sm:px-5" data-lead={l.id}>
                <span className="min-w-0 truncate text-[0.9375rem] text-ink"><span className="font-medium">{l.name}</span>{l.company && l.company !== l.name && <span className="text-muted"> · {l.company}</span>}{l.kind === 'client' && <span className="text-muted"> · our client</span>}</span>
                <span className="text-[0.875rem] text-ink-2 max-sm:hidden" data-lead-step>{stepLabel(l.step)}</span>
                <span className={cn('text-right text-[0.8125rem] tnum', late ? 'font-medium text-bad-600' : 'text-muted')} data-lead-when>{when}</span>
                <span className="flex justify-end max-sm:hidden">{l.owner && <Avatar who={l.owner} size={24} />}</span>
              </button>
            )
          })}
        </div>
      )}
    </Page>
  )
}

/** one lead: call or email, what they said, where it's up to, who has it, its history */
export function LeadModal({ id, level }: { id: string; level: number }) {
  const s = useStore()
  const l = (s.leads || []).find((x) => x.id === id)
  const [note, setNote] = React.useState('')
  if (!l) return null
  const people = insidePeople(s)
  return (
    <Modal level={level} size="md" onClose={s.close} title={l.name} sub={[l.company && l.company !== l.name ? l.company : '', l.kind === 'client' ? 'Our client' : 'New', l.source || ''].filter(Boolean).join(' · ')}>
      <div className="flex flex-col gap-4" data-lead-window={l.id}>
        <div className="grid grid-cols-2 gap-2">
          {l.phone ? <a href={`tel:${l.phone}`} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-forest-700 text-[1rem] font-semibold text-white"><Phone className="h-[1.125rem] w-[1.125rem]" />Call</a> : <span className="inline-flex h-12 items-center justify-center rounded-xl bg-wash text-[0.9375rem] text-muted">No phone</span>}
          {l.email ? <a href={`mailto:${l.email}`} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-wash-2 text-[1rem] font-semibold text-ink"><Mail className="h-[1.125rem] w-[1.125rem]" />Email</a> : <span className="inline-flex h-12 items-center justify-center rounded-xl bg-wash text-[0.9375rem] text-muted">No email</span>}
        </div>
        {/* what they said: one tap — in its history, where it's up to, the next follow-up */}
        {!['won', 'no'].includes(l.step) && (
          <div>
            <div className="mb-2 text-[0.875rem] font-semibold text-ink">What did they say?</div>
            <div className="grid grid-cols-3 gap-2 max-sm:grid-cols-2" data-lead-answers>
              {ANSWERS.map((a) => <button key={a.key} type="button" onClick={() => answerLead(l.id, a.key)} className="h-11 rounded-xl bg-pure px-2 text-[0.9375rem] font-semibold text-ink shadow-[0_1px_2px_rgba(28,27,24,.06),0_0_0_1px_rgba(28,27,24,.08)] transition hover:bg-wash" data-lead-answer={a.key}>{a.label}</button>)}
            </div>
          </div>
        )}
        <div className="divide-y divide-line-2 rounded-xl border border-line bg-white">
          <div className="flex items-center gap-3 px-4 py-2.5">
            <span className="w-24 shrink-0 text-[0.9375rem] text-muted">Where</span>
            <SearchSelect value={l.step} onChange={(v) => setLead(l.id, { step: v as LeadStep }, stepLabel(v as LeadStep), stepLabel(v as LeadStep))} search={false} width={260} label="Where it’s up to" options={LEAD_STEPS.map((x) => ({ key: x.key, label: x.label }))} />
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
        {l.step === 'price' && <Button variant="primary" icon={<CalendarDays />} onClick={() => s.swap({ t: 'newestimate', client: l.company || l.name } as any)} data-lead-estimate>Start an estimate</Button>}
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

/** one lead, by hand */
export function LeadNewModal({ level }: { level: number }) {
  const s = useStore()
  const [f, setF] = React.useState({ name: '', company: '', phone: '', email: '', note: '', kind: 'new' as 'new' | 'client' })
  const ok = !!f.name.trim()
  const add = () => { if (!ok) return; addLeads([{ name: f.name.trim(), company: f.company.trim() || undefined, phone: f.phone.trim() || undefined, email: f.email.trim() || undefined, note: f.note.trim() || undefined, kind: f.kind, owner: meOf(s.role) }]); s.close() }
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }))
  return (
    <Modal level={level} size="md" onClose={s.close} title="Add a lead" footer={<Button className="ml-auto" variant="primary" disabled={!ok} onClick={add} data-lead-save>Add</Button>}>
      <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
        <TextInput data-autofocus value={f.name} onChange={set('name')} placeholder="Name" aria-label="Name" />
        <TextInput value={f.company} onChange={set('company')} placeholder="Company" aria-label="Company" />
        <TextInput value={f.phone} onChange={set('phone')} placeholder="Phone" aria-label="Phone" />
        <TextInput value={f.email} onChange={set('email')} placeholder="Email" aria-label="Email" />
      </div>
      <TextArea value={f.note} onChange={set('note')} placeholder="A note" className="mt-3" rows={2} />
    </Modal>
  )
}

/** bring in the leads we have: paste the list (one a line — name, phone, email, company, any order, or a spreadsheet's
 *  rows), or our clients to reach again */
export function LeadImportModal({ level, clients: asClients }: { level: number; clients?: boolean }) {
  const s = useStore()
  const [text, setText] = React.useState('')
  const [picked, setPicked] = React.useState<string[]>([])
  const [tab, setTab] = React.useState<'list' | 'clients'>(asClients ? 'clients' : 'list')
  const rows = parseLeads(text)
  const all = Object.values(s.clients || {}).filter((c) => !(s.leads || []).some((l) => l.clientId === c.id)).sort((a, b) => a.name.localeCompare(b.name))
  const go = () => {
    if (tab === 'list') addLeads(rows.map((r) => ({ ...r, kind: 'new' as const, owner: meOf(s.role), source: 'The list we had' })))
    else addLeads(all.filter((c) => picked.includes(c.id)).map((c) => ({ name: c.name, company: c.name, phone: (c as any).phone, email: (c as any).email, kind: 'client' as const, clientId: c.id, owner: meOf(s.role), source: 'Our client' })))
    s.close()
  }
  const n = tab === 'list' ? rows.length : picked.length
  return (
    <Modal level={level} size="md" onClose={s.close} title="Bring in leads" footer={<Button className="ml-auto" variant="primary" disabled={!n} onClick={go} data-leads-import-go>{n ? `Add ${n}` : 'Add'}</Button>}>
      <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-[#e6e1d7] p-1" role="tablist">
        {(['list', 'clients'] as const).map((k) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn('h-9 rounded-lg text-[0.9375rem] font-semibold', tab === k ? 'bg-pure text-ink shadow-[0_1px_2px_rgba(0,0,0,.08)]' : 'text-ink-2')}>{k === 'list' ? 'A list' : 'Our clients'}</button>)}
      </div>
      {tab === 'list' ? (
        <>
          <TextArea value={text} onChange={(e) => setText(e.target.value)} rows={8} placeholder={'Paste the list, one a line. Like:\nDavid Klein, 732-555-0101, david@kleinbuild.com, Klein Builders'} data-leads-paste />
          <div className="mt-2 text-[0.875rem] text-muted">{rows.length ? `${rows.length} to add: ${rows.slice(0, 3).map((r) => r.name).join(', ')}${rows.length > 3 ? ` and ${rows.length - 3} more` : ''}` : 'Names, phones, emails and companies, in any order. A spreadsheet’s rows pasted work too.'}</div>
        </>
      ) : (
        <div className="max-h-[50vh] overflow-y-auto rounded-xl border border-line bg-white" data-leads-clients>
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
/** a pasted list into leads: each line one; its phone, its email, the rest its name (and company, after a comma) */
type Pasted = { name: string; company?: string; phone?: string; email?: string }
export function parseLeads(text: string): Pasted[] {
  return text.split(/\r?\n/).map((line): Pasted | null => {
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
/** this week's goal: how many to reach each week */
export function LeadGoalModal({ level }: { level: number }) {
  const s = useStore()
  const [n, setN] = React.useState(String(s.rules.leadGoal || 10))
  const save = () => { const v = Math.max(0, Math.min(500, parseInt(n, 10) || 0)); s.commit((st) => { st.rules.leadGoal = v }, v ? `Goal: reach ${v} a week` : 'No goal', { undo: false }); s.close() }
  return (
    <Modal level={level} size="sm" onClose={s.close} title="Reach how many a week?" footer={<Button className="ml-auto" variant="primary" onClick={save} data-lead-goal-save>Save</Button>}>
      <TextInput type="number" inputMode="numeric" value={n} onChange={(e) => setN(e.target.value)} aria-label="How many a week" className="h-12 text-[1.25rem]" data-lead-goal />
      <div className="mt-2 text-[0.875rem] text-muted">Clients we work with and new ones. Everyone reached counts, whatever they said.</div>
    </Modal>
  )
}
export const _keep = { daysBetween, NOW }
