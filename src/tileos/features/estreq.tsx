/* (Dec 26, 22:20, Jacob: "when you go into something that doesn't have an estimate, just investigate that screen if it's
 * supposed to open that way") It wasn't. A request opened the whole measuring desk with nothing on it, and a job that has no
 * estimate in QuickBooks jumped to a QuickBooks tab. Both open the same small window as an estimate now: whose, when it's
 * due, who has it, what they sent, and one button for what's next */
import * as React from 'react'
import { ChevronDown, ExternalLink, Building2, History, Check, Trash2, XCircle } from 'lucide-react'
import { useStore, meOf } from '@/tileos/store'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import type { Estimate } from '@/tileos/data/estimates'
import { Menu, MenuItem, MenuLabel, MenuSep, Pop, DatePresets } from '@/tileos/components/ui/overlay'
import { Avatar, Button } from '@/tileos/components/ui/core'
import { isoFromLabel, md } from '@/tileos/lib/today'
import { EstShell } from './estlook'
import { EstTag } from './qbestlist'
import { setEstimateDue, estStartTakeoff, docUploaded } from './estflow'
import { setEstimatePeople, peopleOn } from './estpeople'
import { insidePeople } from './steps-ui'

const NEXT = 'max-sm:grow-[999]'
const LINK = 'shrink-0 text-[0.9375rem] font-medium text-brand-700 hover:underline'
function Fact({ name, sub, children }: { name: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-[3.75rem] items-center justify-between gap-4 border-b border-line py-2.5 last:border-b-0" data-ask-fact={name}>
      <span className="min-w-0"><span className="block text-[0.9375rem] font-medium text-ink">{name}</span>{sub && <span className="block break-words text-[0.8125rem] text-muted">{sub}</span>}</span>
      {children}
    </div>
  )
}
/** when it's due, large on the green: a tap changes it */
function Due({ id, due }: { id: string; due?: string }) {
  const [open, setOpen] = React.useState(false)
  const iso = due ? isoFromLabel(due.replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\s+/i, '')) : ''
  return (
    <Pop open={open} onOpenChange={setOpen} align="start" width={380} trigger={
      <button type="button" className="inline-flex items-center gap-1.5 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-white/60" aria-label="Change when it’s due" data-ask-due>{iso ? md(iso) : due || 'No date'}<ChevronDown className="h-5 w-5 text-forest-200" /></button>
    }>
      <div className="font-sans text-[0.875rem] font-semibold tracking-normal text-ink">When is it due?</div>
      <div className="mt-3"><DatePresets value={due} onPick={(d) => { setEstimateDue(id, d); setOpen(false) }} presets={['Today', 'Tomorrow', 'Fri', 'Next Mon']} /></div>
    </Pop>
  )
}

/** a request that has no lines yet */
export function EstAsk({ e, onDesk, level }: { e: Estimate; /** the measuring desk (its files, its history) */ onDesk: (panel?: 'log' | 'same' | { doc: string }) => void; level: number }) {
  const s = useStore()
  const j = s.jobs[e.jobId]
  const [who, setWho] = React.useState<PersonKey>(() => peopleOn(s, e, 'takeoff')[0] || 'takeoff')
  const add = React.useRef<HTMLInputElement>(null)
  const want = React.useRef('')
  const [busy, setBusy] = React.useState('')
  if (!j) return null
  const fresh = e.status === 'request'
  /* what they sent: what's here and what isn't. Nothing said about any of them (brought in from Asana): only the plans */
  const had = s.pricing[e.jobId]?.docs || []
  const docs = had.length ? had : [{ name: 'Plans', status: 'missing' as const, note: '' }]
  const told = s.hist[e.jobId] || []
  const notes = told.find((h) => h.title === 'Notes from Asana')?.detail
  const task = told.map((h) => /https:\/\/app\.asana\.com\/\S+/.exec(h.detail || '')?.[0]).find(Boolean)
  const runs = ['owner', 'pm', 'office'].includes(s.role)
  const open = (doc: string) => { const f = [...s.files].reverse().find((x) => x.jobId === e.jobId && (x as { doc?: string }).doc === doc); if (f) s.open({ t: 'file', id: f.id }); else onDesk({ doc }) }
  const upload = async (list: File[]) => { if (!list.length) return; setBusy(want.current); await docUploaded(e.jobId, want.current, list); setBusy('') }
  const pick = (p: PersonKey) => { setWho(p); if (!fresh) setEstimatePeople(e.id, 'takeoff', [p]) }
  const of = j.client !== j.name ? j.client : ''
  return (
    <EstShell level={level} onClose={s.close} title="No estimate yet" name={j.name} of={of} facts={of || 'No estimate yet'}
      sums={[{ label: 'Due', text: <Due id={e.id} due={e.due} /> }]}
      tag={<EstTag cat={fresh ? 'request' : 'estimating'} />}
      footer={
        <div className="flex w-full items-center justify-end gap-2">
          <Menu align="end" width={250} trigger={<Button className="max-sm:grow" data-ask-more>More</Button>}>
            <MenuItem icon={<History className="h-4 w-4" />} onSelect={() => onDesk('log')}>What happened</MenuItem>
            {runs && <MenuItem icon={<Building2 className="h-4 w-4" />} onSelect={() => onDesk('same')}>It’s for a project we have</MenuItem>}
            {runs && <MenuItem icon={<Check className="h-4 w-4" />} onSelect={() => s.open({ t: 'award', jobId: e.jobId })}>They approved it</MenuItem>}
            {runs && <MenuItem icon={<XCircle className="h-4 w-4" />} onSelect={() => s.open({ t: 'estlost', id: e.id })}>Not going ahead</MenuItem>}
            {runs && <><MenuSep /><MenuItem danger icon={<Trash2 className="h-4 w-4" />} onSelect={() => s.open({ t: 'delete', kind: 'estimate', id: e.id })}>Delete it</MenuItem></>}
          </Menu>
          {fresh ? <Button variant="primary" className={NEXT} onClick={() => { if (who !== meOf(s.role)) return estStartTakeoff(e.id, who); estStartTakeoff(e.id, who, { now: true }); onDesk() }} data-ask-start>{who === meOf(s.role) ? 'Write it' : 'Start the takeoff'}</Button>
            : <Button variant="primary" className={NEXT} onClick={() => onDesk()} data-ask-desk>Write it</Button>}
        </div>
      }>
      <div className="border-t border-forest-200 max-sm:-mt-3 max-sm:border-t-0" data-ask={e.id}>
        <input ref={add} type="file" accept=".pdf,image/*" multiple className="hidden" onChange={(x) => { const f = Array.from(x.target.files || []); x.target.value = ''; void upload(f) }} />
        <Fact name="Takeoff">
          <Menu align="end" width={260} trigger={<button type="button" className="inline-flex shrink-0 items-center gap-2 rounded-md text-[0.9375rem] text-ink outline-none transition-colors hover:text-brand-700" data-ask-who={who}><Avatar who={who} size={24} />{PEOPLE[who].name}<ChevronDown className="h-4 w-4 text-faint" /></button>}>
            <MenuLabel>Who does the takeoff?</MenuLabel>
            {[meOf(s.role), ...insidePeople(s).filter((p) => p !== meOf(s.role))].map((p) => <MenuItem key={p} icon={<Avatar who={p} size={20} />} checked={who === p} onSelect={() => pick(p)}>{p === meOf(s.role) ? 'Me' : PEOPLE[p]?.name}</MenuItem>)}
          </Menu>
        </Fact>
        {docs.map((d) => (
          <Fact key={d.name} name={d.name} sub={d.status === 'missing' ? 'Not here yet' : d.note}>
            {d.status === 'missing'
              ? <button type="button" className={LINK} onClick={() => { want.current = d.name; add.current?.click() }} data-ask-add={d.name}>{busy === d.name ? 'Adding' : 'Add'}</button>
              : <button type="button" className={LINK} onClick={() => open(d.name)} data-ask-open={d.name}>Open</button>}
          </Fact>
        ))}
        {(notes || task) && <Fact name="Notes" sub={notes}>{task ? <a href={task} target="_blank" rel="noopener noreferrer" className={LINK}>Open in Asana</a> : null}</Fact>}
      </div>
    </EstShell>
  )
}

/** a job in QuickBooks with no estimate on it (found by looking for its name) */
export function EstNoneModal({ id, name, of, level }: { id: string; name: string; of: string; level: number }) {
  const s = useStore()
  const same = (a: string) => a.toLowerCase().replace(/[^a-z0-9]+/g, '')
  const job = Object.values(s.jobs).find((j) => same(j.name) === same(name) || (j.address && same(j.address).startsWith(same(name))))
  return (
    <EstShell level={level} onClose={s.close} title="No estimate yet" name={name} of={of} facts={of} sums={[]}
      footer={
        <div className="flex w-full items-center justify-end gap-2">
          {job && <Button className="max-sm:grow" onClick={() => { s.closeAll(); s.go({ page: 'job', id: job.id }) }}>Open the project</Button>}
          <Button variant="primary" className={NEXT} icon={<ExternalLink />} onClick={() => window.open(`https://app.qbo.intuit.com/app/customerdetail?nameId=${encodeURIComponent(id)}`, '_blank', 'noopener')} data-none-qb>Open in QuickBooks</Button>
        </div>
      }>
      <div className="border-t border-forest-200 py-4 text-[0.9375rem] leading-relaxed text-ink-2 max-sm:border-t-0 max-sm:pt-0" data-none={id}>Make one in QuickBooks and it shows here by itself.</div>
    </EstShell>
  )
}

