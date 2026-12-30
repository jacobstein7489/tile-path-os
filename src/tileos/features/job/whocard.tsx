/* (Dec 29, 18:54, Jacob: "when you open up the project… says Infinity… if you click on it, should it give you like WhatsApp, call? Because
 * right now it opens up like a list of other stuff") Whoever is on the job, tapped on the green: WhatsApp, Call, Email, a person at a time.
 * Under them the two things done once in a while: their own page, and someone else in their place. The same card for the customer, the
 * designer, the tile store and the installer. WhatsApp is the job's chat, on him: what's said about a job stays with the job */
import * as React from 'react'
import { ChevronRight, Mail, MessageCircle, Phone } from 'lucide-react'
import { cn } from '@/tileos/lib/utils'
import { useStore, addHist, meOf, type Store } from '@/tileos/store'
import { CUSTOMERS } from '@/tileos/data/jobs'
import { designerOf } from '@/tileos/data/directory'
import { PEOPLE, crewInfo, type Job, type PersonKey, type Reach } from '@/tileos/data/model'
import { Pop } from '@/tileos/components/ui/overlay'
import { SearchSelect } from '@/tileos/components/ui/select'
import { onlyClientsOwn } from '../jobcontacts'
import { goWhatsApp, ten } from '../jobchat'
import { supplierNamed } from '../mailout'
import { tileStoreOf } from '../tiles'
import { installerOf } from '../upcoming'
import { DesignerPick, StorePick } from './details'

export type WhoKind = 'customer' | 'designer' | 'store' | 'crew'
type Person = { key: string; name: string; role?: string; phone?: string; email?: string }
const firstOf = (x: { phone?: string; email?: string; more?: Reach[] } | undefined, k: 'phone' | 'email') => x?.[k]?.trim() || x?.more?.find((r) => r.kind === k && r.value.trim())?.value.trim() || undefined
const person = (key: string, name: string, role: string | undefined, x: { phone?: string; email?: string; more?: Reach[] } | undefined): Person => ({ key, name, role: role && role.trim().toLowerCase() !== name.trim().toLowerCase() ? role : undefined, phone: firstOf(x, 'phone'), email: firstOf(x, 'email') })

/** who to reach, and their page */
export function whoOf(s: Store, job: Job, kind: WhoKind): { name: string; word: string; people: Person[]; open?: { t: string; [k: string]: unknown }; add?: { t: string; [k: string]: unknown } } | null {
  if (kind === 'customer') {
    const c = s.clients[job.clientId] || CUSTOMERS[job.clientId]
    /* on this job first (a homeowner, the super), then the customer's own people, then the office */
    const all = [...(job.contacts || []).map((x, i) => person(`j${i}`, x.name, x.role, x)), ...(c?.contacts || []).filter((x) => !onlyClientsOwn(x, c)).map((x, i) => person(`c${i}`, x.name || x.role || 'Contact', x.name ? x.role : undefined, x)), person('own', job.client, undefined, c)]
    const people = all.filter((x, i) => (x.phone || x.email) && !all.slice(0, i).some((y) => (x.phone ? ten(y.phone) === ten(x.phone) : y.email?.toLowerCase() === x.email?.toLowerCase())))
    return { name: job.client, word: 'Customer', people: people.map((x) => (x.key === 'own' && people.length > 1 ? { ...x, name: 'Office' } : x)), open: { t: 'customer', id: job.clientId }, add: { t: 'jobcontact', jobId: job.id } }
  }
  if (kind === 'designer') {
    const d = designerOf(s.designers, job)
    return d ? { name: d.name, word: 'Designer', people: [person('d', d.contact && !/^(lead |project )?designer$/i.test(d.contact) ? d.contact : d.name, undefined, d)].filter((x) => x.phone || x.email), open: { t: 'designer', id: d.id }, add: { t: 'designer', id: d.id } } : null
  }
  if (kind === 'store') {
    const name = tileStoreOf(s, job.id), x = name ? supplierNamed(s.suppliers, name) : undefined, page = x ? { t: 'supplier', id: x.name } : undefined
    return name ? { name, word: 'Tile store', people: [person('s', x?.contact || name, undefined, x)].filter((y) => y.phone || y.email), open: page, add: page } : null
  }
  const k = (installerOf(s, job) || job.crew) as PersonKey | undefined, m = k && s.team.find((x) => x.key === k), info = k ? crewInfo[k] : undefined
  return k && PEOPLE[k] ? { name: PEOPLE[k].name || PEOPLE[k].short, word: 'Installer', open: { t: 'sub', id: k }, add: { t: 'sub', id: k }, people: [person(k, PEOPLE[k].name || PEOPLE[k].short, undefined, { phone: info?.phone || m?.phone, email: info?.email || m?.email, more: info?.more || m?.more })].filter((y) => y.phone || y.email) } : null
}
const telTo = (v: string) => `tel:${v.replace(/ext.*$/i, '').replace(/[^\d+]/g, '')}`

/** another customer on the job */
function CustomerPick({ job, trigger }: { job: Job; trigger: React.ReactNode }) {
  const s = useStore()
  const set = (id: string) => {
    const c = s.clients[id]
    if (!c || id === job.clientId) return
    s.commit((st) => { const x = st.jobs[job.id]; if (!x) return; const was = x.client; x.clientId = id; x.client = c.name; addHist(st, job.id, { who: meOf(st.role), kind: 'setup', title: `Customer: ${c.name}`, detail: was ? `Was ${was}` : undefined }) }, `${c.name} is the customer`, { sub: job.name })
  }
  return <SearchSelect label="Customer" value={job.clientId} trigger={trigger} width={340} search searchPlaceholder="Type a customer" options={Object.values(s.clients).map((c) => ({ key: c.id, label: c.name, hint: c.kind })).sort((a, b) => a.label.localeCompare(b.label))} onChange={set} />
}

const ACT = 'inline-flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-full px-2 text-[0.875rem] font-semibold transition max-sm:h-11 max-sm:text-[0.9375rem] [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0'
const FOOT = 'flex h-11 w-full items-center gap-2 border-t border-line-2 px-4 text-left text-[0.9375rem] text-ink transition hover:bg-wash max-sm:h-[3.25rem] max-sm:px-5'
export function WhoCard({ job, kind, trigger }: { job: Job; kind: WhoKind; trigger: React.ReactNode }) {
  const s = useStore(), [open, setOpen] = React.useState(false), w = whoOf(s, job, kind)
  if (!w) return <>{trigger}</>
  const office = ['owner', 'pm', 'office', 'estimator'].includes(s.role), go = (m: { t: string; [k: string]: unknown }) => { setOpen(false); s.open(m) }
  const change = <button type="button" className={FOOT} data-who-change={kind}>Change the {w.word.toLowerCase()}</button>
  return (
    <Pop open={open} onOpenChange={setOpen} sheet width={340} className="overflow-hidden p-0" trigger={trigger}>
      <div data-who-card={kind}>
        <div className="px-4 pb-1 pt-3.5 max-sm:px-5">
          <div className="break-words text-[1.125rem] font-semibold leading-snug text-ink" data-who-name>{w.name}</div>
          <div className="text-[0.875rem] text-muted">{w.word}</div>
        </div>
        {w.people.map((x, i) => (
          <div key={x.key} className={cn('px-4 pb-3.5 pt-2 max-sm:px-5', i > 0 && 'border-t border-line-2 pt-3')} data-who-person={x.name}>
            {(w.people.length > 1 || x.name !== w.name) && <div className="flex items-baseline justify-between gap-3"><span className="min-w-0 break-words text-[1rem] font-medium leading-snug text-ink">{x.name}</span>{x.role && <span className="shrink-0 text-[0.875rem] text-muted">{x.role}</span>}</div>}
            {(x.phone || x.email) && <div className="break-words text-[0.9375rem] leading-snug tnum text-ink-2" data-who-number>{x.phone || x.email}</div>}
            {/* the same three places for everyone: WhatsApp under WhatsApp, Call under Call */}
            <div className="mt-2.5 grid grid-cols-[1.4fr_1fr_1fr] gap-2">
              {x.phone && <button type="button" onClick={() => { setOpen(false); goWhatsApp(job.id, x.phone!) }} className={cn(ACT, 'bg-[#dcefe2] text-[#17613a] hover:brightness-[.97]')} data-who-wa><MessageCircle />WhatsApp</button>}
              {x.phone && <a href={telTo(x.phone)} className={cn(ACT, 'bg-wash-2 text-ink hover:bg-wash-3')} data-who-call><Phone />Call</a>}
              {x.email && <a href={`mailto:${x.email}`} className={cn(ACT, 'bg-wash-2 text-ink hover:bg-wash-3')} data-who-mail><Mail />Email</a>}
            </div>
          </div>
        ))}
        {!w.people.length && <div className="flex items-center justify-between gap-3 px-4 pb-3.5 pt-2 text-[0.9375rem] text-muted max-sm:px-5" data-who-none>No phone or email yet{w.add && office && <button type="button" onClick={() => go(w.add!)} className="inline-flex h-10 shrink-0 items-center rounded-full bg-wash-2 px-4 text-[0.875rem] font-semibold text-ink transition hover:bg-wash-3" data-who-add>Add it</button>}</div>}
        {w.open && (office || kind === 'customer') && <button type="button" onClick={() => go(w.open!)} className={FOOT} data-who-open><span className="min-w-0 flex-1 break-words">Open {w.name}</span><ChevronRight className="h-4 w-4 shrink-0 text-faint" /></button>}
        {office && (kind === 'customer' ? <CustomerPick job={job} trigger={change} /> : kind === 'designer' ? <DesignerPick job={job} trigger={change} /> : kind === 'store' ? <StorePick job={job} trigger={change} /> : <button type="button" onClick={() => go({ t: 'installerwin', jobId: job.id })} className={FOOT} data-who-change="crew"><span className="min-w-0 flex-1">Change the installer</span><ChevronRight className="h-4 w-4 shrink-0 text-faint" /></button>)}
      </div>
    </Pop>
  )
}
