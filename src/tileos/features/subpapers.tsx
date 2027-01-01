/* (Dec 10) An installer's papers — his insurance certificate, workers' comp, his W-9 — each one on file with the day it
 * runs out, and its file. Accounting gets a reminder a month before one runs out (Today, "Walter's insurance runs out
 * Jan 15"), and the Installers list says whose papers need something. Kept with the company's settings (one list per
 * installer), the file with the company's files. */
import { askDelete } from '@/tileos/components/ui/sure'
import * as React from 'react'
import { Upload, FileText, Plus } from 'lucide-react'
import { useStore, meOf, newTask, closeTasks, NOW, type Store } from '@/tileos/store'
import { Button, TextInput } from '@/tileos/components/ui/core'
import { Modal, DateField } from '@/tileos/components/ui/overlay'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import type { SubPaper } from '@/tileos/data/directory'
import { TODAY, addDays, daysBetween, md, keptLabel } from '@/tileos/lib/today'
import { keepFiles, openFile } from '@/tileos/lib/files'
import { FormRow } from './formkit'

/** the papers every installer has — and any other one added on his page */
export const PAPERS: { kind: string; name: string; sub: string; expires: boolean }[] = [
  { kind: 'insurance', name: 'Insurance certificate', sub: 'General liability · Cobblestone on it as additional insured', expires: true },
  { kind: 'comp', name: 'Workers’ comp', sub: 'Or a signed exemption', expires: true },
  { kind: 'w9', name: 'W-9', sub: 'For the 1099 at year end', expires: false },
]
/** how long before it runs out the reminder comes */
export const PAPER_LEAD = 30
const kindOf = (k: string) => PAPERS.find((p) => p.kind === k)
export const paperName = (k: string, p?: SubPaper) => p?.name || kindOf(k)?.name || 'Paper'
export const papersOf = (s: Pick<Store, 'rules'>, crew: string): SubPaper[] => s.rules.subPapers?.[crew] || []

export type PaperState = { key: 'missing' | 'out' | 'soon' | 'ok'; text: string }
/** where a paper stands: not on file, ran out (red — it's late), runs out within a month, good */
export function paperState(kind: string, p?: SubPaper): PaperState {
  if (!p) return { key: 'missing', text: 'Not on file' }
  const runs = kindOf(kind)?.expires ?? !!p.expires
  if (runs && p.expires) {
    const n = daysBetween(TODAY, p.expires)
    if (n < 0) return { key: 'out', text: `Ran out ${keptLabel(p.expires)}` }
    if (n <= PAPER_LEAD) return { key: 'soon', text: n === 0 ? 'Runs out today' : `Runs out ${md(p.expires)} · ${n} ${n === 1 ? 'day' : 'days'}` }
    return { key: 'ok', text: `Good till ${keptLabel(p.expires)}` }
  }
  if (runs) return { key: 'soon', text: 'On file · no end day' }
  return { key: 'ok', text: `On file since ${p.on}` }
}
/** each of his papers, the standard ones first */
export function paperRows(s: Pick<Store, 'rules'>, crew: string) {
  const mine = papersOf(s, crew)
  const std = PAPERS.map((x) => ({ kind: x.kind, name: x.name, sub: x.sub, p: mine.find((m) => m.kind === x.kind) }))
  const own = mine.filter((m) => !kindOf(m.kind)).map((m) => ({ kind: m.kind, name: m.name || 'Paper', sub: '', p: m as SubPaper | undefined }))
  return [...std, ...own].map((r) => ({ ...r, st: paperState(r.kind, r.p) }))
}
/** what his papers need, in a few words — the first thing that needs doing ("Insurance ran out Dec 1", "2 not on file") */
export function papersWord(s: Pick<Store, 'rules'>, crew: string): { text: string; tone?: 'bad' | 'warn' } {
  const rows = paperRows(s, crew)
  const out = rows.filter((r) => r.st.key === 'out')
  const soon = rows.filter((r) => r.st.key === 'soon')
  const missing = rows.filter((r) => r.st.key === 'missing')
  const short = (n: string) => n.replace(/ certificate$/, '')
  if (out.length) return { text: `${short(out[0].name)} ran out${out.length > 1 ? ` +${out.length - 1}` : ''}`, tone: 'bad' }
  if (soon.length) return { text: `${short(soon[0].name)} runs out ${soon[0].p?.expires ? md(soon[0].p.expires) : 'soon'}`, tone: 'warn' }
  if (missing.length) return { text: missing.length === 1 ? `${short(missing[0].name)} not on file` : `${missing.length} not on file`, tone: 'warn' }
  return { text: 'All on file' }
}
/** whoever does the books — the reminder is theirs */
const booksBy = (s: Pick<Store, 'team'>): PersonKey => (s.team.find((m) => m.role === 'accounting' && m.status === 'active')?.key || 'accounting') as PersonKey

/** put a paper on file (or a new one over the old): its day, its file — and the reminder a month before it runs out */
export function savePaper(crew: string, kind: string, o: { name?: string; expires?: string; fileId?: string }) {
  const S = useStore.getState()
  const who = PEOPLE[crew as PersonKey]?.short || 'The installer'
  S.commit((s) => {
    const list = ((s.rules.subPapers ||= {})[crew] ||= [])
    const was = list.find((p) => p.kind === kind)
    const p: SubPaper = { kind, ...(o.name?.trim() ? { name: o.name.trim() } : was?.name ? { name: was.name } : {}), ...(o.expires ? { expires: o.expires } : {}), ...(o.fileId || was?.fileId ? { fileId: o.fileId || was?.fileId } : {}), on: NOW, by: meOf(s.role) }
    if (was) Object.assign(was, p, { expires: o.expires || undefined })
    else list.push(p)
    /* the old reminder goes; a new one waits for a month before this one runs out */
    closeTasks(s, s.tasks.filter((t) => t.state !== 'done' && t.action?.kind === `subpaper:${crew}:${kind}`).map((t) => t.id), 'A new one is on file')
    if (o.expires) {
      const lead = addDays(o.expires, -PAPER_LEAD)
      const name = paperName(kind, p).replace(/^./, (c) => c.toLowerCase())
      newTask(s, {
        jobId: '', title: `${who}’s ${name.replace(/^w-9$/i, 'W-9')} runs out ${keptLabel(o.expires)}`, where: 'Get the new one from him and put it on file', type: 'Setup',
        /* on Accounting's Today a month before it runs out (inside the month already: today) */
        owner: booksBy(s), for: ['accounting'], tone: 'warn', state: 'now', due: keptLabel(lead > TODAY ? lead : TODAY),
        action: { label: 'Put the new one on file', kind: `subpaper:${crew}:${kind}` },
      })
    }
  }, `${paperName(kind, { kind, name: o.name, on: '', by: '' })} on file · ${who}`, { close: true, sub: o.expires ? `Good till ${keptLabel(o.expires)}. Accounting gets a reminder a month before.` : undefined })
}
export function dropPaper(crew: string, kind: string) {
  const S = useStore.getState()
  S.commit((s) => {
    const list = s.rules.subPapers?.[crew]
    if (list) s.rules.subPapers![crew] = list.filter((p) => p.kind !== kind)
    closeTasks(s, s.tasks.filter((t) => t.state !== 'done' && t.action?.kind === `subpaper:${crew}:${kind}`).map((t) => t.id), 'Deleted')
  }, 'Paper deleted', { close: true })
}

/** his papers: each one where it stands — a tap opens it */
export function PapersList({ crew, canEdit }: { crew: PersonKey; canEdit: boolean }) {
  const s = useStore()
  const rows = paperRows(s, crew)
  return (
    <div className="flex flex-col gap-3" data-sub-papers={crew}>
      <div className="overflow-hidden rounded-xl border border-line bg-white">
        {rows.map((r) => (
          <button key={r.kind} type="button" disabled={!canEdit && !r.p?.fileId} onClick={() => s.open({ t: 'subpaper', crew, kind: r.kind })} data-paper={r.kind} data-paper-state={r.st.key}
            className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-t border-line-2 px-4 py-3 text-left transition first:border-t-0 row-hover disabled:cursor-default">
            <span className="min-w-0">
              <span className="block break-words text-[0.9375rem] font-semibold text-ink">{r.name}</span>
              {r.sub && <span className="block break-words text-[0.8125rem] text-muted">{r.sub}</span>}
            </span>
            <span className={cn('text-right text-[0.875rem] tnum', r.st.key === 'out' ? 'font-medium text-bad-600' : r.st.key === 'soon' || r.st.key === 'missing' ? 'font-medium text-warn-700' : 'text-ink-2')} data-paper-word>{r.st.text}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {canEdit && <Button size="sm" variant="ghost" icon={<Plus />} onClick={() => s.open({ t: 'subpaper', crew, kind: 'x' + Date.now().toString(36) })} data-paper-add>Another paper</Button>}
        <span className="ml-auto text-[0.8125rem] text-muted">Accounting gets a reminder a month before one runs out.</span>
      </div>
    </div>
  )
}

/** one paper: its file, the day it runs out */
export function SubPaperModal({ crew, kind, level }: { crew: PersonKey; kind: string; level: number }) {
  const s = useStore()
  const p = papersOf(s, crew).find((x) => x.kind === kind)
  const std = kindOf(kind)
  const [name, setName] = React.useState(p?.name || '')
  const [expires, setExpires] = React.useState(p?.expires || '')
  const [fileId, setFileId] = React.useState(p?.fileId || '')
  const [busy, setBusy] = React.useState(false)
  const input = React.useRef<HTMLInputElement>(null)
  const file = fileId ? s.files.find((f) => f.id === fileId) : undefined
  const canEdit = ['owner', 'pm', 'office', 'accounting', 'site'].includes(s.role)
  const runs = std ? std.expires : true
  const ok = !!(std || name.trim()) && (!runs || !!expires || !!fileId)
  const up = async (f?: File) => {
    if (!f) return
    setBusy(true)
    const k = await keepFiles(`installer-${crew}`, [f], 'paperwork', { quiet: true, hist: false })
    setBusy(false)
    if (k.recs[0]) setFileId(k.recs[0].id)
  }
  const who = PEOPLE[crew]?.name || crew
  return (
    <Modal level={level} size="md" onClose={s.close} title={std?.name || p?.name || 'Another paper'} sub={who}
      footer={canEdit ? <>
        {p && <Button variant="ghost" onClick={() => askDelete('Delete this paper?', () => dropPaper(crew, kind), `${std?.name || p.name || 'The paper'}, ${who}`)} data-paper-drop>Delete</Button>}
        <div className="ml-auto" aria-hidden />
        <Button variant="primary" disabled={!ok || busy} onClick={() => savePaper(crew, kind, { name: std ? undefined : name, expires: runs ? expires || undefined : undefined, fileId: fileId || undefined })} data-paper-save>Save</Button>
      </> : undefined}>
      <div data-paper-win={kind}>
        {!std && <FormRow label="What it is"><TextInput data-autofocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Lead-safe certificate" aria-label="What it is" data-paper-name /></FormRow>}
        <FormRow label="The paper" hint={std?.sub}>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {file ? <button type="button" onClick={() => void openFile(file)} className="inline-flex min-w-0 items-center gap-2 rounded-[0.625rem] border border-line bg-white px-3 py-2 text-left text-[0.875rem] font-medium text-ink hover:border-brand-300" data-paper-file><FileText className="h-4 w-4 shrink-0 text-faint" /><span className="min-w-0 break-words">{file.name}</span></button> : null}
            {canEdit && <Button size="sm" icon={<Upload />} disabled={busy} onClick={() => input.current?.click()} data-paper-upload>{busy ? 'Uploading' : file ? 'Another file' : 'Upload it'}</Button>}
            <input ref={input} type="file" accept=".pdf,image/*" className="hidden" aria-label="The paper" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void up(f) }} data-paper-input />
          </div>
        </FormRow>
        {runs && (
          <FormRow label="Runs out" hint="Accounting gets a reminder a month before.">
            <DateField label="Runs out" value={expires} onChange={setExpires} placeholder="The day it runs out" data-paper-expires={expires} />
          </FormRow>
        )}
      </div>
    </Modal>
  )
}
