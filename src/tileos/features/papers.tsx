/* (Dec 7) Papers in, the easy way — while the projects that were already going get set up.
 * Drop them (a phone: tap, and pick them): each one goes to its project as what it is —
 *   · the estimate: kept as its estimate, and read: its rooms and their square feet go into the Scope of work (when the
 *     project has none yet); when it names the tiles too, they're read right after
 *   · the tile paperwork: kept as the tile paperwork, and read: every tile onto its walls and floors
 *   · the plans, a PO, anything else: kept with the project (Documents)
 * What it is comes from its name ("828 Clyde estimate.pdf"); one whose name doesn't say asks, one tap. On Set up
 * projects many at once, for any of the projects: each to the project its name says, or it asks which. The reading
 * goes one paper at a time, by itself: the bar on top of every screen shows it, and the project says what came of it. */
import * as React from 'react'
import { create } from 'zustand'
import { Check, FileText, Upload, X, CircleAlert, Loader2, MoreHorizontal, Trash2 } from 'lucide-react'
import { useStore, type Store } from '@/tileos/store'
import { Modal, Menu, MenuItem } from '@/tileos/components/ui/overlay'
import { removeProjectFile } from './job/takeout'
import { SearchSelect } from '@/tileos/components/ui/select'
import { cn } from '@/tileos/lib/utils'
import { keepFiles, sizeLabel, showFile } from '@/tileos/lib/files'
import { showPop } from '@/tileos/lib/pop'
import { useReading } from '@/tileos/lib/reading'
import type { Job } from '@/tileos/data/model'
import type { FileRec } from '@/tileos/data/jobs'
import { estimateInto, bringInFiles, paperMark } from './bringin'
import { readPaperworkFor } from './paperread'
import { projectIn } from '@/tileos/lib/projectin'
import { ListHead, WinTile, WIN_LIST_CARD } from './winhead'

export type PaperKind = 'estimate' | 'paperwork' | 'plans' | 'po' | 'other'
export const PAPER_KINDS: { key: PaperKind; label: string; hint: string }[] = [
  { key: 'estimate', label: 'Estimate', hint: 'Its rooms go into the Scope of work' },
  { key: 'paperwork', label: 'Tile paperwork', hint: 'Its tiles go onto the walls and floors' },
  { key: 'plans', label: 'Plans', hint: 'Kept with the project' },
  { key: 'po', label: 'PO', hint: 'Kept with the project' },
  { key: 'other', label: 'Something else', hint: 'Kept with the project' },
]
const kindLabel = (k: PaperKind) => PAPER_KINDS.find((x) => x.key === k)?.label || 'File'
/** a file's name in plain words: "828_Clyde-Estimate (2).pdf" → " 828 clyde estimate 2 " */
const plain = (n: string) => ` ${n.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_\-.()[\]#,]+/g, ' ').toLowerCase().replace(/\s+/g, ' ').trim()} `
/** what a paper is, from its name — nothing when its name doesn't say */
export function kindOfPaper(name: string): PaperKind | undefined {
  const n = plain(name)
  if (/ (po|p o|purchase order) /.test(n) || / po ?\d/.test(n)) return 'po'
  if (/ (estimate|estimates|est|proposal|quote|bid) /.test(n) || / est ?\d/.test(n)) return 'estimate'
  if (/ (paperwork|selections?|room sheets?|tile (schedule|sheets?|selections?|list)|finish(es)? schedule) /.test(n)) return 'paperwork'
  if (/ (plans?|drawings?|arch|architectural|elevations?) /.test(n) || /^ a ?\d/.test(n)) return 'plans'
  return undefined
}
/** the projects that are going — won, not finished (the same as Set up projects lists), by name */
const PRICING = ['request', 'estimating', 'proposal', 'followup']
const openJobs = (s: Pick<Store, 'jobs'>) => Object.values(s.jobs).filter((j) => !PRICING.includes(j.stage) && !['closeout', 'complete'].includes(j.stage)).sort((a, b) => a.name.localeCompare(b.name))
/** the project a paper is for, from its name — the projects that are going first */
export function projectOfPaper(s: Store, name: string): Job | undefined {
  const words = name.replace(/\.[a-z0-9]{2,5}$/i, '')
  return projectIn(words, openJobs(s)) || projectIn(words, Object.values(s.jobs))
}
const READABLE = (f: File) => /pdf|image/.test(f.type) || /\.(pdf|jpe?g|png|webp|heic)$/i.test(f.name)

/* one reading at a time — a stack of papers doesn't jam the AI; each waits its turn (closing a window doesn't stop it) */
let queue: Promise<unknown> = Promise.resolve()
const inTurn = (f: () => Promise<unknown>) => { queue = queue.then(f, f).catch(() => undefined); return queue }

/** one paper into its project, as what it is: kept right away; an estimate or tile paperwork read in its turn */
export async function fileInto(jobId: string, file: File, kind: PaperKind): Promise<{ read: boolean }> {
  const job = useStore.getState().jobs[jobId]
  if (!job) return { read: false }
  if (kind === 'estimate') {
    /* (Dec 24) its mark: on the file and on what it puts in the scope — removed, it takes that out with it */
    const src = paperMark()
    await keepFiles(jobId, [file], 'other', { quiet: true, doc: 'Estimate', src }).catch(() => undefined)
    if (!READABLE(file)) return { read: false }
    void inTurn(() => estimateInto(jobId, file, { kept: true, src }).catch(() => undefined))
    return { read: true }
  }
  if (kind === 'paperwork') {
    await keepFiles(jobId, [file], 'paperwork', { quiet: true }).catch(() => undefined)
    if (!READABLE(file)) return { read: false }
    void inTurn(() => readPaperworkFor(useStore.getState().jobs[jobId] || job, [file], { kept: true }).catch(() => undefined))
    return { read: true }
  }
  await keepFiles(jobId, [file], kind === 'plans' ? 'plans' : 'other', { quiet: true, doc: kind === 'plans' ? 'Plans' : kind === 'po' ? 'PO' : undefined }).catch(() => undefined)
  return { read: false }
}
/** what the pop-up says once they're in: how many, and what's being read */
function sayAdded(n: number, read: number, one?: string) {
  const what = 'the rooms go into the Scope of work, the tiles onto the walls and floors. The bar on top shows it.'
  showPop({
    title: n === 1 ? `${one || 'The paper'} is in` : `${n} papers are in`,
    sub: !read ? (n === 1 ? 'Kept with the project, under Documents.' : 'Kept with their projects, under Documents.')
      : n === 1 ? `It’s being read now: ${what}`
        : read === n ? `They’re being read now: ${what}`
          : `${read === 1 ? 'One of them is' : `${read} of them are`} being read now: ${what}`,
    tone: 'ok',
  })
}

/** a project's papers, as each one is: what it is and its name — an estimate or tile paperwork says how its reading went */
export function papersOf(s: Pick<Store, 'files'>, jobId: string): (FileRec & { what: string })[] {
  return s.files
    .filter((f) => f.jobId === jobId && f.kind !== 'photo')
    .map((f) => ({ ...f, what: f.kind === 'paperwork' ? 'Tile paperwork' : f.doc === 'Estimate' ? 'Estimate' : f.doc === 'PO' ? 'PO' : f.kind === 'plans' || f.doc === 'Plans' ? 'Plans' : f.doc || 'File' }))
}

/* ---------------- where papers are dropped (a computer) or picked (a tap) ---------------- */
export function PaperDrop({ onFiles, label = 'Drop the papers here', sub = 'The estimate, the tile paperwork, the plans. Or click to pick them', phoneLabel = 'Add the papers', phoneSub = 'The estimate, the tile paperwork, the plans', className }: {
  onFiles: (f: File[]) => void; label?: string; sub?: string; phoneLabel?: string; phoneSub?: string; className?: string
}) {
  const ref = React.useRef<HTMLInputElement>(null)
  const [over, setOver] = React.useState(false)
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => ref.current?.click()}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ref.current?.click() } }}
      onDragOver={(e) => { if (Array.from(e.dataTransfer.types).includes('Files')) { e.preventDefault(); e.stopPropagation(); setOver(true) } }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOver(false); const l = Array.from(e.dataTransfer.files || []); if (l.length) onFiles(l) }}
      className={cn('flex min-h-[4.25rem] cursor-pointer items-center gap-3.5 rounded-[1rem] border-[1.5px] border-dashed px-4 py-3 text-left outline-none transition-colors focus-visible:border-brand-400', over ? 'border-brand-400 bg-brand-50' : 'border-[#d2d2d6] bg-[#f8f8fa] hover:border-brand-300 hover:bg-[#f6f8fe]', className)}
      data-paper-drop
    >
      <input ref={ref} type="file" multiple accept="application/pdf,image/*,.doc,.docx,.xls,.xlsx,.csv" className="hidden" aria-label="Add the papers" onClick={(e) => e.stopPropagation()} onChange={(e) => { const l = Array.from(e.target.files || []); e.target.value = ''; if (l.length) onFiles(l) }} data-paper-input />
      <span className={cn('inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors', over ? 'bg-brand-600 text-white' : 'bg-pure text-brand-600 shadow-[0_1px_2px_rgba(0,0,0,.07)]')}><Upload className="h-[1.125rem] w-[1.125rem]" strokeWidth={2.2} /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[0.9375rem] font-semibold leading-snug text-ink"><span className="max-sm:hidden">{over ? 'Let go to add them' : label}</span><span className="sm:hidden">{phoneLabel}</span></span>
        <span className="block text-[0.8125rem] leading-snug text-muted"><span className="max-sm:hidden">{sub}</span><span className="sm:hidden">{phoneSub}</span></span>
      </span>
    </div>
  )
}

/* ---------------- one project's papers (its set-up window) ---------------- */
/** a project's papers in its set-up window: drop them (or tap), each in as what its name says — the ones whose name
 *  doesn't say ask, one tap — and the ones it has, each with what it is (an estimate being read says so) */
export function ProjectPapers({ job }: { job: Job }) {
  const s = useStore()
  const [ask, setAsk] = React.useState<File[]>([])
  const papers = papersOf(s, job.id)
  const by = useReading((x) => x.by)
  const readingNow = Object.values(by).filter((r) => r.jobId === job.id)
  const put = async (list: File[]) => {
    const known = list.map((f) => ({ f, k: kindOfPaper(f.name) }))
    const go = known.filter((x) => x.k)
    let read = 0
    for (const x of go) { if ((await fileInto(job.id, x.f, x.k!)).read) read++ }
    if (go.length) sayAdded(go.length, read, go.length === 1 ? kindLabel(go[0].k!) : undefined)
    const unknown = known.filter((x) => !x.k).map((x) => x.f)
    if (unknown.length) setAsk((a) => [...a, ...unknown])
  }
  const answer = async (f: File, k: PaperKind) => {
    setAsk((a) => a.filter((x) => x !== f))
    const { read } = await fileInto(job.id, f, k)
    sayAdded(1, read ? 1 : 0, kindLabel(k))
  }
  const reading = (what: string) => readingNow.find((r) => (what === 'Estimate' ? r.kind === 'estimate' : what === 'Tile paperwork' ? r.kind === 'paperwork' : false))
  /* what came of it: the rooms the Scope of work has, the tiles the project has */
  const rooms = (s.rooms[job.id] || []).length
  const tiles = Object.keys(s.tiles[job.id] || {}).length
  const cameOf = (what: string) => (what === 'Estimate' && rooms ? `${rooms} ${rooms === 1 ? 'room' : 'rooms'} in the Scope of work` : what === 'Tile paperwork' && tiles ? `${tiles} ${tiles === 1 ? 'tile' : 'tiles'}` : '')
  return (
    <div className="flex min-w-0 flex-col gap-2.5" data-project-papers={papers.length}>
      <PaperDrop onFiles={(l) => void put(l)} />
      {/* a paper whose name doesn't say what it is: one tap */}
      {ask.map((f, i) => (
        <div key={`${f.name}:${i}`} className="rounded-[0.875rem] bg-[#fdf6e7] px-3.5 py-2.5" data-paper-ask={f.name}>
          <div className="flex min-w-0 items-center gap-2 text-[0.875rem] font-medium text-ink"><CircleAlert className="h-4 w-4 shrink-0 text-warn-600" /><span className="min-w-0 break-words">{f.name}<span className="text-muted"> · what is it?</span></span></div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {PAPER_KINDS.map((k) => <button key={k.key} type="button" onClick={() => void answer(f, k.key)} className="inline-flex h-9 items-center rounded-full bg-pure px-3.5 text-[0.84375rem] font-semibold text-ink-2 shadow-[0_1px_2px_rgba(0,0,0,.06)] transition hover:bg-brand-50 hover:text-brand-700" data-paper-kind={k.key}>{k.label}</button>)}
          </div>
        </div>
      ))}
      {papers.length > 0 && (
        <div className={WIN_LIST_CARD} data-papers-list>
          {papers.slice(-8).reverse().map((f) => {
            const r = reading(f.what)
            return (
              <div key={f.id} className="flex min-w-0 items-center gap-1" data-paper-row={f.id}>
              <button type="button" onClick={() => void showFile(f)} className="flex min-h-12 w-full min-w-0 flex-1 items-center gap-3 py-2 text-left transition-colors hover:bg-black/[.02]" data-paper={f.what} title={f.name}>
                <FileText className="h-[1.125rem] w-[1.125rem] shrink-0 text-muted" />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block text-[0.9375rem] font-medium text-ink">{f.what}{!r && cameOf(f.what) && <span className="font-normal text-muted"> · {cameOf(f.what)}</span>}</span>
                  <span className="block break-words text-[0.8125rem] text-muted">{f.name}</span>
                </span>
                {r ? (r.failed
                  ? <span className="shrink-0 text-[0.8125rem] font-medium text-bad-600">Couldn’t read it</span>
                  : <span className="inline-flex shrink-0 items-center gap-1.5 text-[0.8125rem] font-medium text-brand-700"><Loader2 className="h-3.5 w-3.5 animate-spin" />Reading</span>)
                  : <Check className="h-4 w-4 shrink-0 text-ok-600" strokeWidth={2.6} />}
              </button>
              {/* (Dec 24, Jacob: "I uploaded the wrong estimate… how do I delete the whole thing?") */}
              {!r && (
                <Menu align="end" width={220} trigger={<button type="button" aria-label={`More · ${f.name}`} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-faint transition hover:bg-wash hover:text-ink" data-paper-more><MoreHorizontal className="h-4 w-4" /></button>}>
                  <MenuItem danger icon={<Trash2 className="h-4 w-4" />} onSelect={() => removeProjectFile(useStore.getState(), f)} data-paper-remove>{f.what === 'Estimate' ? 'Remove this estimate' : 'Remove'}</MenuItem>
                </Menu>
              )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

/* ---------------- many at once, for any of the projects (Set up projects) ---------------- */
type Pending = { id: string; file: File; jobId: string; kind: PaperKind | '' }
const usePending = create<{ list: Pending[] }>(() => ({ list: [] }))
let pid = 0
/** papers dropped on Set up projects: each to the project its name says (or it asks), and as what it is — the window to
 *  look them over opens */
export function addPapers(files: File[], /** (Dec 16) added on a project: theirs, whatever their names say */ jobId?: string) {
  const s = useStore.getState()
  const fresh: Pending[] = files.map((file) => ({ id: `pp${++pid}`, file, jobId: jobId || projectOfPaper(s, file.name)?.id || '', kind: kindOfPaper(file.name) || '' }))
  usePending.setState((x) => ({ list: [...x.list, ...fresh] }))
  if (!s.modals.some((m) => m.t === 'papers')) s.open({ t: 'papers' })
}
const setOne = (id: string, p: Partial<Pending>) => usePending.setState((x) => ({ list: x.list.map((y) => (y.id === id ? { ...y, ...p } : y)) }))

/** the papers dropped, one line each: its name, the project it goes to, what it is — then Add them */
export function PapersModal({ level }: { level: number }) {
  const s = useStore()
  const list = usePending((x) => x.list)
  const open = openJobs(s)
  const rest = Object.values(s.jobs).filter((j) => !open.includes(j)).sort((a, b) => a.name.localeCompare(b.name))
  const projects = [...open.map((j) => ({ key: j.id, label: j.name, hint: j.address && j.address !== j.name ? j.address.split(',')[0] : undefined })), ...rest.map((j) => ({ key: j.id, label: j.name, hint: 'Not going now' }))]
  const missing = list.filter((p) => !p.jobId).length
  const close = () => { usePending.setState({ list: [] }); s.close() }
  const add = async () => {
    if (missing || !list.length) return
    const all = [...list]
    usePending.setState({ list: [] })
    s.close()
    let read = 0
    for (const p of all) { if ((await fileInto(p.jobId, p.file, p.kind || 'other')).read) read++ }
    sayAdded(all.length, read, all.length === 1 ? kindLabel(all[0].kind || 'other') : undefined)
  }
  const n = list.length
  return (
    <Modal
      level={level}
      size="md"
      onClose={close}
      title="Add the papers"
      header={<ListHead kind={{ icon: <FileText />, label: 'Papers' }} title={n === 1 ? 'Add the paper' : `Add the ${n} papers`} sub={missing ? `${missing === 1 ? '1 needs' : `${missing} need`} its project` : 'Each to its project, as what it is'} attrs={{ 'data-papers-head': '' }}
        actions={<WinTile main icon={<Check />} disabled={!!missing || !n} onClick={() => void add()} data-papers-add>{missing ? 'Pick the projects first' : n === 1 ? 'Add it' : `Add the ${n}`}</WinTile>} />}
    >
      <div className={WIN_LIST_CARD} data-papers>
        {list.map((p) => (
          <div key={p.id} className="py-3" data-paper-line={p.file.name} data-paper-job={p.jobId} data-paper-kind-now={p.kind}>
            <div className="flex min-w-0 items-center gap-2.5">
              <FileText className="h-[1.125rem] w-[1.125rem] shrink-0 text-muted" />
              <span className="min-w-0 flex-1 break-words text-[0.9375rem] font-medium leading-snug text-ink" title={p.file.name}>{p.file.name}</span>
              <span className="shrink-0 text-[0.8125rem] text-faint tnum">{sizeLabel(p.file.size)}</span>
              <button type="button" onClick={() => usePending.setState((x) => ({ list: x.list.filter((y) => y.id !== p.id) }))} aria-label="Leave this one out" title="Leave this one out" className="-mr-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-faint transition hover:bg-black/[.05] hover:text-ink" data-paper-remove><X className="h-4 w-4" /></button>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 pl-[1.75rem] max-sm:grid-cols-1 max-sm:pl-0">
              <span className={cn('min-w-0 rounded-[0.75rem]', !p.jobId && 'ring-1 ring-warn-300')} data-paper-project>
                <SearchSelect label="Project" value={p.jobId} options={projects} onChange={(id) => setOne(p.id, { jobId: id })} placeholder="Which project?" search plain width={340} className="w-full"
                  /* an estimate for a project that isn't in Tile OS yet: bring it in from it */
                  footer={{ label: 'A new project, from this estimate', onClick: () => { const left = usePending.getState().list.filter((y) => y.id !== p.id); usePending.setState({ list: left }); if (!left.length) s.close(); bringInFiles([p.file]) } }} />
              </span>
              <span className="min-w-0" data-paper-what>
                <SearchSelect label="What it is" value={p.kind} options={PAPER_KINDS.map((k) => ({ key: k.key, label: k.label, hint: k.hint }))} onChange={(k) => setOne(p.id, { kind: k as PaperKind })} placeholder="What is it?" search={false} plain width={320} className="w-full" />
              </span>
            </div>
          </div>
        ))}
        {!n && <div className="py-8 text-center text-[0.875rem] text-muted">Nothing to add.</div>}
      </div>
    </Modal>
  )
}

/** a page that takes papers dropped anywhere on it (Set up projects): while files are dragged over it, the whole page
 *  says so — let go, and the window to look them over opens */
export function usePageDrop(on: boolean) {
  const [over, setOver] = React.useState(false)
  React.useEffect(() => {
    if (!on) return
    let depth = 0
    const files = (e: DragEvent) => Array.from(e.dataTransfer?.types || []).includes('Files')
    const enter = (e: DragEvent) => { if (!files(e)) return; depth++; setOver(true) }
    const leave = (e: DragEvent) => { if (!files(e)) return; depth = Math.max(0, depth - 1); if (!depth) setOver(false) }
    const overF = (e: DragEvent) => { if (files(e)) e.preventDefault() }
    const drop = (e: DragEvent) => {
      if (!files(e)) return
      e.preventDefault(); depth = 0; setOver(false)
      /* a window open over the page (a project's set-up) takes its own drops */
      if (useStore.getState().modals.some((m) => !m.dock)) return
      const l = Array.from(e.dataTransfer?.files || [])
      if (l.length) addPapers(l)
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('dragover', overF)
    window.addEventListener('drop', drop)
    return () => { window.removeEventListener('dragenter', enter); window.removeEventListener('dragleave', leave); window.removeEventListener('dragover', overF); window.removeEventListener('drop', drop) }
  }, [on])
  return over
}
