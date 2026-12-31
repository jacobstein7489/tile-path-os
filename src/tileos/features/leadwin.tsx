/* (Dec 31, 8:44, Jacob: "the leads page can use some help… not that premium, easy… you add a comment, you can edit it, you can delete it… I want to
 * start bringing in stuff there") A lead's window, the same as every window: on the green who they are, where it's up to (tap it), Call, WhatsApp,
 * Email. Then who has it and the next follow-up, how it went (one tap: it's in the history, the goals count it, the next follow-up is set), their
 * projects, and the comments with the box at the bottom, each line's words his to change or delete. A comment is read for what it says by itself
 * ("call Monday"). Adding one: say it, paste it, or take a picture of a card, and it fills in. Bringing them in: any file, any list, a picture.
 *   (8:47: "I see the addresses when you type in. It doesn't work the same way… it should pop up from the real maps") Every address here is
 *   Google's own as it's typed, the same box as a new project's, and it's a pin on the map */
import * as React from 'react'
import { ArrowUp, Camera, Check, FileText, Loader2, Mail, MessageCircle, Navigation, Pencil, Phone, Plus, Trash2, Upload } from 'lucide-react'
import { useStore, meOf } from '@/tileos/store'
import { Button, NO_SUGGEST, Segmented, TextArea, TextInput } from '@/tileos/components/ui/core'
import { AddressInput } from '@/tileos/components/ui/address'
import { Menu, MenuItem, MenuSep, Modal } from '@/tileos/components/ui/overlay'
import { Mic, addSaid } from '@/tileos/components/ui/mic'
import { askDelete } from '@/tileos/components/ui/sure'
import { SearchSelect } from '@/tileos/components/ui/select'
import { cn } from '@/tileos/lib/utils'
import { REAL } from '@/tileos/lib/save'
import { useDrop } from '@/tileos/lib/dropfiles'
import { mapsRoute } from '@/tileos/lib/route'
import { openWhatsAppTo } from '@/tileos/lib/share'
import { isoFromLabel, labelFromIso, md, pickedLabel } from '@/tileos/lib/today'
import { PEOPLE, STAGE_LABEL, type PersonKey } from '@/tileos/data/model'
import { ANSWERS, LEAD_STEPS, PROJ_STEPS, projStepLabel, stepLabel, type Lead, type LeadStep, type ProjStep } from '@/tileos/data/leads'
import type { Pin } from '@/lib/mappin'
import { FormHead, FormRow } from './formkit'
import { Notes, type NoteLine } from './notes'
import { WinHead, WinRow, WinTile, tileCls } from './winhead'
import { insidePeople } from './steps-ui'
import { OPEN, addLeads, addProject, already, deleteLead, dayWord, dropLeadLine, editLeadLine, goesToo, noteLead, noteMeans, phoneWords, removeProject, setLead, setProject, stepOf, telOf, wentLead } from './leadlist'
import { readComment, readLeads, type Found } from './leadread'

const CAP = 'text-[0.9375rem] font-semibold text-ink'
/* what the app wrote by itself: a quiet line, not a comment */
const SYS = /^(Added\b|Project added · |Came in on |Wrote again on |Moved to )/
type Line = NoteLine & { at: number; edited?: boolean }
/** its history, oldest first: what was known when it came in, then every call, visit and comment */
function linesFor(l: Lead): Line[] {
  const src = l.source || '', from = !src || /WhatsApp/.test(src) ? '' : /^(The list we had|Our list)$/.test(src) ? ' from our list' : /^(Our|Seen) /.test(src) ? `, ${src.charAt(0).toLowerCase()}${src.slice(1)}` : ` from ${/^(The|A) /.test(src) ? src.charAt(0).toLowerCase() + src.slice(1) : src}`
  const first = l.log[0], out: Line[] = []
  l.log.forEach((g, at) => {
    const own = SYS.test(g.what) || LEAD_STEPS.some((x) => x.label === g.what), m = /^Project added · (.+)$/.exec(g.what)
    out.push({ at, who: /WhatsApp$/.test(g.what) ? 'system' : g.who, date: md(g.date), ...(g.time ? { time: g.time } : {}), note: !own, ...(g.edited ? { edited: true } : {}),
      text: m ? `Added ${m[1]}` : g.what === 'Added' ? `Added this lead${from}` : own && !SYS.test(g.what) ? `Moved to ${g.what}` : `${g.kind && !/^(Called|Visited|Followed)/.test(g.what) && ANSWERS.some((x) => x.label === g.what) ? (g.kind === 'visit' ? 'Visited. ' : 'Called. ') : ''}${g.what.replace(/ · /g, '. ')}` })
  })
  /* what was known when it came in: right after that */
  if (l.note) out.splice(1, 0, { at: -1, who: src === 'WhatsApp' ? 'system' : first?.who || l.owner || 'system', date: md(l.made), text: l.note, note: true })
  return out
}

export function LeadModal({ id, level }: { id: string; level: number }) {
  const s = useStore(), l = (s.leads || []).find((x) => x.id === id), me = meOf(s.role), [how, setHow] = React.useState<'call' | 'visit'>('call')
  if (!l) return null
  const k = stepOf(s, l), open = OPEN(k), job = l.jobId ? s.jobs[l.jobId] : undefined, people = insidePeople(s), company = l.company && l.company !== l.name ? l.company : l.kind === 'client' ? 'Our client' : ''
  const estimate = () => s.swap({ t: 'newreq', name: l.company || l.name, address: l.projects?.[0]?.address || l.address || '', est: true, lead: l.id }), edit = () => s.open({ t: 'leadnew', id: l.id })
  const add = (t: string) => { const at = noteLead(l.id, t); if (at >= 0) void readComment(l.name, t).then((m) => { if (m) noteMeans(l.id, at, m) }).catch(() => undefined) }
  const header = (
    <WinHead
      kind={{ label: stepLabel(k) }}
      place={company || 'Company'}
      title={l.name}
      edit={{ title: l.name, onTitle: (v) => setLead(l.id, { name: v.trim() }), onSub: () => undefined }}
      where={[l.phone && phoneWords(l.phone), l.email].filter(Boolean).join(' · ') || undefined}
      cat={{ label: stepLabel(k), current: k, options: job ? undefined : LEAD_STEPS.filter((x) => x.key !== 'sent').map((x) => ({ key: x.key, label: x.label })), onPick: job ? undefined : (v) => { if (v !== k) setLead(l.id, { step: v as LeadStep, ...(v === 'won' || v === 'no' ? { next: undefined } : {}) }, stepLabel(v as LeadStep), `Moved to ${stepLabel(v as LeadStep)}`) } }}
      actions={<>
        {l.phone ? <a href={telOf(l.phone)} className={tileCls(true)} data-lead-call-win><Phone />Call</a> : <WinTile main icon={<Phone />} onClick={edit} data-lead-phone>Add a phone</WinTile>}
        {l.phone && <WinTile icon={<MessageCircle />} onClick={() => openWhatsAppTo(l.phone, '')} data-lead-whatsapp>WhatsApp</WinTile>}
        {l.email && <a href={`mailto:${l.email}`} className={tileCls()} data-lead-email><Mail />Email</a>}
      </>}
      moreItems={[<MenuItem key="edit" icon={<Pencil className="h-4 w-4" />} onSelect={edit} data-lead-edit>Edit</MenuItem>, !job && k !== 'price' ? <MenuItem key="est" icon={<FileText className="h-4 w-4" />} onSelect={estimate}>Start an estimate</MenuItem> : null]}
      remove={() => askDelete(`Delete ${l.name}?`, () => deleteLead(l.id), goesToo(s, l))}
      who={l.owner} whoText={l.owner ? undefined : 'Nobody yet'} whoLabel="Who has it"
      whoPick={people.length > 1 ? { people, me, current: l.owner, onPick: (p) => setLead(l.id, { owner: p }, `${PEOPLE[p]?.short || 'They'} ${p === me ? 'have' : 'has'} it`.replace(/^.* have it$/, 'You have it')) } : undefined}
      state={open ? <span className={l.next ? undefined : 'text-muted'}>{l.next ? (l.next < isoFromLabel('Today')! ? 'Today' : labelFromIso(l.next)) : 'No day'}</span> : undefined}
      stateLabel="Follow up"
      whenPick={open ? { value: l.next ? pickedLabel(l.next) : undefined, title: 'Follow up', onPick: (x) => { const d = isoFromLabel(x); if (d) setLead(l.id, { next: d }, `Follow up ${dayWord(d)}`) }, ...(l.next ? { onClear: () => setLead(l.id, { next: undefined }, 'No follow-up') } : {}) } : undefined}
      rows={<>
        <ProjectLines l={l} />
        {job
          ? <WinRow k="estimate" label="Estimate" value={<span className="min-w-0"><span className="block">{job.name}</span><span className="block text-[0.875rem] font-normal text-muted">{STAGE_LABEL[job.stage] || job.stage}</span></span>} tap onClick={() => s.open({ t: 'job', id: job.id })} data-lead-job={job.id} />
          : k === 'price' ? <WinRow k="estimate" label="Estimate" value={<span className="text-brand-700">Start one</span>} tap onClick={estimate} data-lead-estimate /> : null}
      </>}
      attrs={{ 'data-lead-window': l.id }}
    />
  )
  return (
    <Modal level={level} size="md" side onClose={s.close} header={header} title={l.name}>
      <div className="flex flex-col gap-6">
        {open && (
          <section data-lead-went>
            <div className="flex items-center justify-between gap-3">
              <span className={CAP}>How did it go?</span>
              <Segmented value={how} onChange={setHow} items={[{ key: 'call', label: 'Called' }, { key: 'visit', label: 'Visited' }]} />
            </div>
            {/* what they said: one tap. Three and two, every one lined up */}
            <div className="mt-2.5 grid grid-cols-6 gap-2" data-lead-answers>
              {ANSWERS.map((a, i) => <button key={a.key} type="button" onClick={() => { wentLead(l.id, how, a.key); setHow('call') }} className={cn('inline-flex h-11 items-center justify-center rounded-[0.75rem] bg-wash px-2 text-center text-[0.9375rem] font-medium leading-tight text-ink transition hover:bg-wash-2 active:bg-wash-3', i < 3 ? 'col-span-2' : 'col-span-3')} data-lead-answer={a.key}>{a.label}</button>)}
            </div>
          </section>
        )}
        <Notes kind="lead" me={me} notes={[]} events={linesFor(l)} isNote={(x) => !!x.note} placeholder="Write what they said" onAdd={add} onEdit={(x, t) => editLeadLine(l.id, (x as Line).at, t)} onDelete={(x) => dropLeadLine(l.id, (x as Line).at)} />
      </div>
    </Modal>
  )
}

/** "88 Ocean Ave" and "Long Branch, NJ": a line each */
const lineOf = (a: string) => { const [street, ...rest] = a.split(','); return { street: street.trim(), town: rest.join(',').replace(/,?\s*(USA|United States)\s*$/i, '').trim() } }
/** (Dec 23, Jacob: "add multiple projects… which project you drive around… which project belongs to who") their projects, each a line of the window:
 *  where it is. Tapped: Directions, its estimate, change it, take it off. (Dec 31, 8:47: "it should pop up from the real maps") Its address is
 *  Google's own, as it's typed: here, and when it's changed */
function ProjectLines({ l }: { l: Lead }) {
  const s = useStore(), ps = l.projects || [], [form, setForm] = React.useState<{ id?: string; address: string; name: string; step: ProjStep; spot: Pin | null } | null>(null)
  const pinOf = (p: Pin | null) => (p && p.lat != null && p.lng != null ? { lat: p.lat, lng: p.lng } : undefined)
  const save = () => {
    if (!form?.address.trim()) return
    const o = { address: form.address.trim(), name: form.name.trim() || undefined }, was = form.id ? ps.find((p) => p.id === form.id) : undefined
    if (was) setProject(l.id, was.id, { ...o, step: form.step, pin: pinOf(form.spot) || (was.address === o.address ? was.pin : undefined) }, 'Saved'); else addProject(l.id, { ...o, pin: pinOf(form.spot) })
    setForm(null)
  }
  const box = form && (
    <div className="flex flex-col gap-2 py-3" data-lead-project-form>
      <AddressInput data-autofocus autoFocus value={form.address} onChange={(v) => setForm((x) => x && { ...x, address: v })} spot={form.spot} onSpot={(p) => setForm((x) => x && { ...x, spot: p })} onKeyUp={(e) => { if (e.key === 'Escape') setForm(null) }} placeholder="Start typing the address" aria-label="Address" className="h-11" data-lead-project-address />
      <div className="flex gap-2">
        <TextInput value={form.name} onChange={(e) => setForm((x) => x && { ...x, name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') save() }} placeholder="Its name, if it has one" aria-label="Name" className="h-11 min-w-0 flex-1" />
        {form.id && <SearchSelect value={form.step} onChange={(v) => setForm((x) => x && { ...x, step: v as ProjStep })} search={false} width={200} label="Where it’s up to" options={PROJ_STEPS.map((x) => ({ key: x.key, label: x.label }))} />}
      </div>
      <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button><Button variant="primary" disabled={!form.address.trim()} onClick={save} data-lead-project-add>{form.id ? 'Save' : 'Add'}</Button></div>
    </div>
  )
  const fresh = () => setForm({ address: '', name: '', step: 'new', spot: null }), plus = <span className="inline-flex items-center gap-1.5 text-brand-700"><Plus className="h-4 w-4" strokeWidth={2.4} />{ps.length ? 'Add another' : 'Add one'}</span>
  return (
    <>
      {ps.map((p, i) => {
        if (form?.id === p.id) return <div key={p.id}>{box}</div>
        const at = lineOf(p.address), under = [p.name ? p.address.replace(/,?\s*(USA|United States)\s*$/i, '') : at.town, p.step !== 'new' ? projStepLabel(p.step) : '', p.note].filter(Boolean).join(' · ')
        return (
          <Menu key={p.id} align="end" width={220} trigger={<WinRow k="project" label={i ? '' : ps.length > 1 ? 'Projects' : 'Project'} tap aria-label={`${p.name || p.address}. Directions, an estimate, change it`} data-lead-project={p.id}
            value={<span className="min-w-0 break-words"><span className="block">{p.name || at.street}</span>{under && <span className="block text-[0.875rem] font-normal leading-snug text-muted">{under}</span>}</span>} />}>
            <MenuItem icon={<Navigation className="h-4 w-4" />} onSelect={() => window.open(mapsRoute([p.pin ? `${p.pin.lat},${p.pin.lng}` : p.address]), '_blank', 'noopener')} data-lead-project-directions>Directions</MenuItem>
            {!p.jobId && <MenuItem icon={<FileText className="h-4 w-4" />} onSelect={() => s.swap({ t: 'newreq', name: l.company || l.name, address: p.address, est: true, lead: l.id })}>Start an estimate</MenuItem>}
            <MenuItem icon={<Pencil className="h-4 w-4" />} onSelect={() => setForm({ id: p.id, address: p.address, name: p.name || '', step: p.step, spot: p.pin ? ({ ...p.pin, url: mapsRoute([`${p.pin.lat},${p.pin.lng}`]) } as Pin) : null })} data-lead-project-edit>Edit</MenuItem>
            <MenuSep />
            <MenuItem danger icon={<Trash2 className="h-4 w-4" />} onSelect={() => askDelete('Delete this project?', () => removeProject(l.id, p.id), [p.name || p.address, `From ${l.company || l.name}`].join('. '))} data-lead-project-remove>Delete</MenuItem>
          </Menu>
        )
      })}
      {form && !form.id ? <div>{box}</div> : <WinRow k="project-new" label={ps.length ? '' : 'Project'} tap value={plus} onClick={fresh} aria-label="Add a project" className="[&>svg:last-child]:hidden" data-lead-project-new />}
    </>
  )
}

/* ================= adding them ================= */
/** what was read, on its way from Add a lead to the list of them (a page with more than one on it) */
let handed: Found[] | null = null
/** say it, paste it, or take a picture (a card, a sign at a site, a screenshot): it fills in */
function FillBox({ onFound }: { onFound: (l: Found[]) => void }) {
  const [text, setText] = React.useState(''), [busy, setBusy] = React.useState(false), [why, setWhy] = React.useState(''), pic = React.useRef<HTMLInputElement>(null), ready = !!text.trim() && !busy
  const read = async (o: { text?: string; files?: File[] }) => {
    if (busy) return
    setBusy(true); setWhy('')
    try { const l = await readLeads(o); if (l.length) { onFound(l); setText('') } else setWhy('Nobody found in it. Fill it in below.') } catch (e: any) { setWhy(e?.message || 'It couldn’t be read. Fill it in below.') } finally { setBusy(false) }
  }
  const round = 'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors'
  return (
    <div className="mb-4" data-lead-fill>
      <div className="flex min-h-[3.25rem] items-center gap-1 rounded-[0.875rem] border border-brand-200 bg-brand-50/60 pl-4 pr-1.5 focus-within:border-brand-300 focus-within:ring-2 focus-within:ring-brand-100 sm:min-h-12">
        {busy ? <span className="flex flex-1 items-center gap-2.5 text-[0.9375rem] text-ink-2" role="status"><Loader2 className="h-4 w-4 animate-spin text-brand-600" />Reading it</span> : (
          <input {...NO_SUGGEST} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && ready) { e.preventDefault(); void read({ text }) } }} placeholder="Say it or paste it" aria-label="Say it or paste it" className="h-11 min-w-0 flex-1 bg-transparent text-[1rem] text-ink outline-none placeholder:text-muted sm:text-[0.9375rem]" data-lead-fill-text />
        )}
        <Mic size="sm" bare onText={(t) => setText((v) => addSaid(v, t))} />
        <button type="button" onClick={() => pic.current?.click()} disabled={busy} aria-label="A picture of a card or a sign" title="A picture of a card, a sign or a screenshot" className={cn(round, 'text-ink-2 hover:bg-brand-100')} data-lead-fill-pic><Camera className="h-[1.125rem] w-[1.125rem]" /></button>
        <button type="button" onClick={() => void read({ text })} disabled={!ready} aria-label="Fill it in" title="Fill it in" className={cn(round, ready ? 'bg-brand-600 text-white hover:bg-brand-700' : 'text-faint')} data-lead-fill-go><ArrowUp className="h-[1.0625rem] w-[1.0625rem]" strokeWidth={2.6} /></button>
        <input ref={pic} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => { const f = Array.from(e.target.files || []); e.target.value = ''; if (f.length) void read({ files: f }) }} data-lead-fill-file />
      </div>
      {why && <p className="mt-1.5 text-[0.875rem] leading-snug text-warn-700" role="alert">{why}</p>}
    </div>
  )
}
/** one lead: added, or who they are changed */
export function LeadNewModal({ level, id }: { level: number; id?: string }) {
  const s = useStore(), was = id ? (s.leads || []).find((x) => x.id === id) : undefined, me = meOf(s.role)
  const [f, setF] = React.useState({ name: was?.name || '', company: was?.company || '', phone: was?.phone || '', email: was?.email || '', address: '', note: '' }), [spot, setSpot] = React.useState<Pin | null>(null)
  const ok = !!(f.name.trim() || f.company.trim()), or = (v: string) => v.trim() || undefined, set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }))
  const who = { name: f.name.trim() || f.company.trim(), company: f.name.trim() ? or(f.company) : undefined, phone: or(f.phone), email: or(f.email) }
  /* on Leads already: that one, not a second */
  const twin = !was && ok ? (s.leads || []).find((l) => already([l], who)) : undefined
  const save = () => {
    if (!ok) return
    if (was) { setLead(was.id, who); s.close(); return }
    const pin = spot && spot.lat != null && spot.lng != null ? { lat: spot.lat, lng: spot.lng } : undefined
    addLeads([{ ...who, note: or(f.note), kind: 'new', owner: me, projects: f.address.trim() ? [{ address: f.address.trim(), pin }] : undefined }]); s.close()
  }
  const found = (l: Found[]) => {
    if (l.length > 1) { handed = l; s.swap({ t: 'leadimport' }); return }
    const x = l[0]
    setF((y) => ({ name: x.name || y.name, company: x.company || y.company, phone: x.phone || y.phone, email: x.email || y.email, address: x.projects?.[0] || y.address, note: x.note || y.note })); if (x.projects?.[0]) setSpot(null)
  }
  const enter = (e: React.KeyboardEvent) => { if (e.key === 'Enter') save() }
  return (
    <Modal level={level} size="md" onClose={s.close} title={was ? 'Edit the lead' : 'Add a lead'} header={<FormHead k="lead" title={was ? 'Edit the lead' : 'Add a lead'} />} bodyClass="px-6 py-5 max-sm:px-4"
      footer={<>{twin && <button type="button" onClick={() => s.swap({ t: 'lead', id: twin.id })} className="min-w-0 text-left text-[0.875rem] font-semibold text-brand-700 hover:underline" data-lead-twin>{twin.name} is on Leads already. Open</button>}<Button className="ml-auto" variant="primary" disabled={!ok || !!twin} onClick={save} data-lead-save>{was ? 'Save' : 'Add the lead'}</Button></>}>
      {!was && !!REAL.ai && <FillBox onFound={found} />}
      <FormRow label="Who">
        <div className="grid grid-cols-2 gap-2 max-sm:grid-cols-1" onKeyDown={enter}><TextInput data-autofocus value={f.name} onChange={set('name')} placeholder="Name" aria-label="Name" className="h-10" /><TextInput value={f.company} onChange={set('company')} placeholder="Company" aria-label="Company" className="h-10" /></div>
      </FormRow>
      <FormRow label="Phone and email">
        <div className="grid grid-cols-2 gap-2 max-sm:grid-cols-1" onKeyDown={enter}><TextInput type="tel" value={f.phone} onChange={set('phone')} placeholder="Phone" aria-label="Phone" className="h-10" /><TextInput type="email" value={f.email} onChange={set('email')} placeholder="Email" aria-label="Email" className="h-10" /></div>
      </FormRow>
      {!was && <>
        <FormRow label="Their project"><AddressInput value={f.address} onChange={(v) => setF((x) => ({ ...x, address: v }))} spot={spot} onSpot={setSpot} placeholder="Start typing the address" aria-label="The project’s address" className="h-10" data-lead-address /></FormRow>
        <FormRow label="Comment"><TextArea value={f.note} onChange={set('note')} placeholder="What you know about them" rows={2} data-lead-new-note /></FormRow>
      </>}
    </Modal>
  )
}

/** bring in the leads we have: any file, any list, a picture. What's in it shows first; untick whoever doesn't belong. Or our own clients, to
 *  reach again */
export function LeadImportModal({ level, clients: asClients }: { level: number; clients?: boolean }) {
  const s = useStore(), me = meOf(s.role), [tab, setTab] = React.useState<'list' | 'clients'>(asClients ? 'clients' : 'list'), [text, setText] = React.useState(''), [busy, setBusy] = React.useState(''), [why, setWhy] = React.useState('')
  const [found, setFound] = React.useState<Found[] | null>(() => { const h = handed; handed = null; return h }), [off, setOff] = React.useState<number[]>([]), [picked, setPicked] = React.useState<string[]>([]), [q, setQ] = React.useState('')
  const file = React.useRef<HTMLInputElement>(null), stop = React.useRef<AbortController | null>(null)
  React.useEffect(() => () => stop.current?.abort(), [])
  const read = async (o: { text?: string; files?: File[] }, what: string) => {
    if (busy) return
    const ac = new AbortController(); stop.current = ac
    setBusy(what); setWhy('')
    try { const l = await readLeads(o, ac.signal); if (ac.signal.aborted) return; if (l.length) { setFound(l); setOff([]) } else setWhy('Nobody found in it.') } catch (e: any) { if (!ac.signal.aborted) setWhy(e?.message || 'It couldn’t be read.') } finally { if (!ac.signal.aborted) setBusy('') }
  }
  const files = (l: File[]) => { if (l.length) void read({ files: l }, l.length === 1 ? l[0].name : `${l.length} files`) }, drop = useDrop(files, { paste: true, off: tab !== 'list' || !!found })
  const on = (x: Found) => already(s.leads || [], x), adding = (found || []).filter((x, i) => !off.includes(i) && !on(x))
  const team = insidePeople(s), ownerOf = (n?: string): PersonKey | undefined => { const w = (n || '').trim().toLowerCase(); return w ? team.find((p) => (PEOPLE[p]?.name || '').toLowerCase() === w || (PEOPLE[p]?.name || '').toLowerCase().split(' ')[0] === w.split(' ')[0]) : undefined }
  const all = Object.values(s.clients || {}).filter((c) => !(s.leads || []).some((l) => l.clientId === c.id)).sort((a, b) => a.name.localeCompare(b.name)), shown = all.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase()))
  const n = tab === 'clients' ? picked.length : found ? adding.length : 0
  const go = () => {
    if (tab === 'clients') addLeads(all.filter((c) => picked.includes(c.id)).map((c) => ({ name: c.name, company: c.name, phone: (c as any).phone, email: (c as any).email, kind: 'client' as const, clientId: c.id, owner: me, source: 'Our client' })))
    else addLeads(adding.map((r) => ({ name: r.name, company: r.company, phone: r.phone, email: r.email, note: r.note, projects: r.projects, kind: 'new' as const, owner: ownerOf(r.owner) || me, source: r.source || 'Our list' })))
    s.close()
  }
  const box = (yes: boolean) => <span className={cn('inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2', yes ? 'border-forest-700 bg-forest-700 text-white' : 'border-[#cfc8bc] bg-pure')}>{yes && <Check className="h-3.5 w-3.5" strokeWidth={3} />}</span>
  const ROW = 'flex min-h-12 w-full items-center gap-3 border-t border-line-2 px-4 py-2 text-left first:border-t-0'
  return (
    <Modal level={level} size="md" onClose={s.close} title="Bring in leads" header={<FormHead k="leadimport" title={found ? `${found.length} found` : 'Bring in leads'} kicker={found ? 'Untick whoever doesn’t belong.' : undefined} />} bodyClass="px-6 py-5 max-sm:px-4"
      footer={<>
        {found && <Button variant="ghost" onClick={() => { setFound(null); setOff([]) }}>Back</Button>}
        {tab === 'list' && !found ? <Button className="ml-auto" variant="primary" disabled={!text.trim() || !!busy} onClick={() => void read({ text }, 'it')} data-leads-read>Read it</Button> : <Button className="ml-auto" variant="primary" disabled={!n} onClick={go} data-leads-import-go>{n ? `Add ${n}` : 'Add'}</Button>}
      </>}>
      {!found && <Segmented value={tab} onChange={setTab} className="mb-4 grid w-full grid-cols-2 [&>button]:justify-center" items={[{ key: 'list', label: 'A list' }, { key: 'clients', label: 'Our clients' }]} />}
      {found ? (
        <div className="max-h-[56vh] overflow-y-auto rounded-xl border border-line bg-pure" data-leads-found={found.length}>
          {found.map((x, i) => { const had = on(x), yes = !had && !off.includes(i), more = [x.company, x.phone, x.email].filter(Boolean).join(' · '); return (
            <button key={i} type="button" disabled={had} aria-pressed={yes} onClick={() => setOff((l) => (yes ? [...l, i] : l.filter((k) => k !== i)))} className={cn(ROW, !had && 'hover:bg-wash')} data-leads-row={i}>
              {box(yes)}
              <span className="min-w-0 flex-1"><span className={cn('block break-words text-[0.9375rem] font-medium leading-snug', yes ? 'text-ink' : 'text-muted')}>{x.name}</span>{(more || had) && <span className="block break-words text-[0.875rem] leading-snug text-muted">{had ? 'On Leads already' : more}</span>}{!had && x.projects && <span className="block break-words text-[0.875rem] leading-snug text-muted">{x.projects.join('; ')}</span>}</span>
            </button>) })}
        </div>
      ) : tab === 'list' ? (
        busy ? <div className="flex min-h-[13rem] flex-col items-center justify-center gap-3 rounded-[0.875rem] border border-line bg-pure px-6 text-center" role="status" data-leads-reading><Loader2 className="h-6 w-6 animate-spin text-brand-600" /><span className="break-words text-[0.9375rem] text-ink-2">Reading {busy}</span></div> : (
          <>
            <input ref={file} type="file" accept=".xlsx,.xlsm,.xls,.csv,.tsv,.txt,.vcf,application/pdf,image/*" multiple hidden onChange={(e) => { const l = Array.from(e.target.files || []); e.target.value = ''; files(l) }} data-leads-file />
            <button type="button" {...drop.props} onClick={() => file.current?.click()} className={cn('flex w-full flex-col items-center gap-1 rounded-[0.875rem] border-[1.5px] border-dashed px-6 py-6 text-center transition-colors', drop.over ? 'border-brand-400 bg-brand-50' : 'border-[#c9c1b4] bg-pure hover:bg-wash')} data-leads-file-pick>
              <Upload className="mb-1 h-6 w-6 text-forest-700" /><span className="text-[1rem] font-semibold text-ink">Pick a file or a picture</span><span className="text-[0.875rem] leading-snug text-muted">Excel, a PDF, a screenshot, a card</span>
            </button>
            <TextArea value={text} onChange={(e) => setText(e.target.value)} rows={5} placeholder="Or paste it here, any way it’s written" className="mt-3" data-leads-paste />
            {why && <p className="mt-2 text-[0.875rem] leading-snug text-warn-700" role="alert" data-leads-why>{why}</p>}
          </>
        )
      ) : (
        <>
          <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a client" aria-label="Find a client" className="mb-2 h-10" />
          <div className="max-h-[46vh] overflow-y-auto rounded-xl border border-line bg-pure" data-leads-clients>
            {shown.map((c) => { const yes = picked.includes(c.id); return <button key={c.id} type="button" aria-pressed={yes} onClick={() => setPicked((x) => (yes ? x.filter((k) => k !== c.id) : [...x, c.id]))} className={cn(ROW, 'hover:bg-wash')}>{box(yes)}<span className="min-w-0 flex-1 break-words text-[0.9375rem] text-ink">{c.name}</span></button> })}
            {!shown.length && <div className="px-4 py-6 text-center text-[0.9375rem] text-muted">{all.length ? 'Nobody by that name.' : 'Every client is on Leads already.'}</div>}
          </div>
        </>
      )}
    </Modal>
  )
}
