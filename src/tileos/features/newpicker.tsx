/* + New (what to add, for which project — only what fits your login), and the colored option tiles other windows use */
import * as React from 'react'
import { SayItBar } from './capture'
import {
  FileText, Building2, ListTodo, CalendarPlus, Sparkles, Wrench, ContactRound, PackageCheck,
  MessageCircleQuestion, ArrowLeftRight, PackageX, Truck, Gavel, Phone, ClipboardList, Wallet, StickyNote, TriangleAlert, PackagePlus, Upload, ChevronLeft, ChevronRight,
} from 'lucide-react'
import { useStore, type Modal as M } from '@/tileos/store'
import { Modal } from '@/tileos/components/ui/overlay'
import { cn } from '@/tileos/lib/utils'
import { STAGE_LABEL, type Stage, type Role } from '@/tileos/data/model'

export const TILE_COLORS = {
  blue: { solid: '#2f5bd8', tint: '#f0f4fe', line: '#d9e2f9' },
  violet: { solid: '#7357d6', tint: '#f5f2fe', line: '#e3dcf8' },
  indigo: { solid: '#4f55d0', tint: '#f1f1fd', line: '#dcddf7' },
  cyan: { solid: '#1586a8', tint: '#ecf7fa', line: '#cde8f0' },
  amber: { solid: '#d1870f', tint: '#fdf6e9', line: '#f3e2c0' },
  rose: { solid: '#d0456f', tint: '#fdf0f4', line: '#f5d6e0' },
  teal: { solid: '#15897a', tint: '#ebf7f5', line: '#cce9e4' },
  orange: { solid: '#d9631e', tint: '#fdf2eb', line: '#f5dac8' },
  red: { solid: '#cf3d2e', tint: '#fdf0ee', line: '#f4d3ce' },
  green: { solid: '#22894f', tint: '#edf7f1', line: '#cde9d8' },
  slate: { solid: '#5b6575', tint: '#eeeef0', line: '#dfe2e7' },
} as const
export type TileColor = keyof typeof TILE_COLORS

/** one colored option — a solid icon on a soft tint of the same color */
export function ColorTile({ label, hint, icon: I, color, onClick, selected }: { label: string; hint?: string; icon: React.ElementType; color: TileColor; onClick: () => void; selected?: boolean }) {
  const c = TILE_COLORS[color]
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn('group flex min-h-[5.75rem] flex-col items-start gap-2 rounded-[0.8125rem] border p-3 text-left transition duration-150 hover:-translate-y-px hover:shadow-[0_0.5rem_1.125rem_-0.625rem_rgba(20,26,36,.28)] max-sm:min-h-0 max-sm:flex-row max-sm:items-center max-sm:gap-2.5 max-sm:p-2.5', selected && 'ring-2')}
      style={{ background: c.tint, borderColor: c.line, ...(selected ? ({ '--tw-ring-color': c.solid } as React.CSSProperties) : {}) }}
    >
      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[0.625rem] text-white shadow-[0_0.125rem_0.375rem_-0.125rem_rgba(0,0,0,.28)] max-sm:h-8 max-sm:w-8" style={{ background: c.solid }}>
        <I className="h-[1.125rem] w-[1.125rem]" strokeWidth={2} />
      </span>
      <span className="min-w-0">
        <span className="block text-[0.84375rem] font-semibold leading-tight text-ink max-sm:text-[0.8125rem]">{label}</span>
        {hint && <span className="mt-0.5 line-clamp-2 block text-[0.75rem] leading-snug text-[#5b6372] max-sm:hidden">{hint}</span>}
      </span>
    </button>
  )
}

/** who each option is for — a login sees only what fits its job (the site manager doesn't make POs or take payments;
 *  the books don't log site issues or decisions) */
const FOR: Record<string, Role[]> = {
  /* the site manager's + New stays short — only the extras: a problem, what's needed on site, more tile, touch-ups,
     a delivery, a task, a note, a meeting (a walkthrough with the designer, the GC). The daily update isn't here: it's
     on his Today every work day by itself. No POs, change orders or new projects */
  task: ['owner', 'pm', 'office', 'takeoff', 'estimator', 'materials', 'accounting', 'site'],
  meeting: ['owner', 'pm', 'office', 'takeoff', 'estimator', 'materials', 'site'],
  po: ['owner', 'pm', 'office', 'estimator', 'materials'],
  moretile: ['owner', 'pm', 'office', 'estimator', 'materials', 'site'],
  punch: ['owner', 'pm', 'office', 'site'],
  daily: ['owner', 'pm', 'office'],
  question: ['owner', 'pm', 'office', 'site', 'estimator'],
  change: ['owner', 'pm', 'office', 'estimator'],
  shortage: ['owner', 'pm', 'office', 'site', 'materials'],
  delivery: ['site', 'materials'],
  decision: ['owner', 'pm', 'office', 'site', 'estimator', 'takeoff'],
  call: ['owner', 'pm', 'office', 'takeoff', 'estimator', 'site', 'materials', 'accounting'],
  problem: ['owner', 'pm', 'office', 'site', 'materials', 'estimator'],
  payment: ['accounting'],
  newreq: ['owner', 'pm', 'office', 'takeoff', 'estimator'],
  newproject: ['owner', 'pm', 'office'],
  bringin: ['owner', 'pm', 'office'],
  newrepair: ['owner', 'pm', 'office'],
  newclient: ['owner', 'pm', 'office', 'estimator', 'accounting'],
}
export const allowedFor = (role: Role, key: string) => !FOR[key] || FOR[key].includes(role)

type Pick = { k: string; l: string; h: string; i: React.ElementType; m: (jobId?: string) => M; job?: boolean }

/** what this login picks on + New, on this device (kept for later: what's used most) */
const USE_KEY = (role: Role) => `tileos-new-use:${role}`
function usedOf(role: Role): Record<string, number> { try { return JSON.parse(localStorage.getItem(USE_KEY(role)) || '{}') || {} } catch { return {} } }
function noteUse(role: Role, k: string) { try { const u = usedOf(role); u[k] = (u[k] || 0) + 1; localStorage.setItem(USE_KEY(role), JSON.stringify(u)) } catch { /* fine */ } }
/** the project a window is open on, or the project page — "New" starts on it */
function projectInView(s: ReturnType<typeof useStore.getState>) {
  const top = [...s.modals].reverse().find((m) => m.t === 'job' && m.id)
  return (top?.id as string | undefined) || (s.route.page === 'job' ? s.route.id : undefined)
}
const STAGE_RANK: Partial<Record<Stage, number>> = { installation: 0, scheduled: 1, punch: 2, ready: 3, verification: 4, setup: 5, awarded: 6, proposal: 7, followup: 7, estimating: 8, request: 9, closeout: 10, complete: 11 }

/* + New — everything your login adds, on one screen (no "More"): the project on top (the one you're in, or pick one),
 * then three parts, each with its own soft color and every choice the same size: what happens on the job site (warm),
 * the paperwork and calls (blue), starting something new (green). Problem is red — red is for problems. What your login
 * adds most comes first in each part. */
type Group = 'site' | 'office'
const ADD: (Pick & { c: TileColor; g: Group })[] = [
  { k: 'need', l: 'Need something on site', h: 'Material or a tool. Brought to the job, on someone’s list until it’s dropped off', i: Truck, c: 'orange', g: 'site', m: (j) => ({ t: 'need', jobId: j }) },
  { k: 'moretile', l: 'Order more tile', h: 'Short on tile. A tile PO to the store for the extra, with a number to follow', i: PackagePlus, c: 'cyan', g: 'site', m: (j) => ({ t: 'moretile', jobId: j }) },
  { k: 'problem', l: 'Problem', h: 'Tile broken, wrong or missing · site not ready · anything that holds the job up', i: TriangleAlert, c: 'red', g: 'site', job: true, m: (j) => ({ t: 'problem', jobId: j! }) },
  { k: 'punch', l: 'Touch-ups', h: 'A list for the crew, with photos', i: Sparkles, c: 'violet', g: 'site', m: (j) => ({ t: 'punchnew', jobId: j }) },
  { k: 'daily', l: 'Daily update', h: 'What the crew tiled today', i: ClipboardList, c: 'blue', g: 'site', m: (j) => ({ t: 'record', type: 'daily', jobId: j }) },
  { k: 'delivery', l: 'Tile came in', h: 'Count the boxes. It says right away if anything is short', i: PackageCheck, c: 'teal', g: 'site', m: (j) => ({ t: 'receivetile', jobId: j }) },
  { k: 'shortage', l: 'Damaged or wrong', h: 'Tile or material that came broken, wrong or short', i: PackageX, c: 'rose', g: 'site', m: (j) => ({ t: 'record', type: 'shortage', jobId: j }) },
  { k: 'question', l: 'Site issue or question', h: 'Something on site needs an answer', i: MessageCircleQuestion, c: 'amber', g: 'site', m: (j) => ({ t: 'record', type: 'question', jobId: j }) },
  { k: 'task', l: 'To-do', h: 'Something someone has to do', i: ListTodo, c: 'blue', g: 'office', m: (j) => ({ t: 'newtask', jobId: j }) },
  { k: 'note', l: 'Note', h: 'A call, a decision. Anything to remember', i: StickyNote, c: 'amber', g: 'office', job: true, m: (j) => ({ t: 'note', jobId: j! }) },
  { k: 'meeting', l: 'Meeting', h: 'A meeting or a walkthrough. A day, a time, who’s in it', i: CalendarPlus, c: 'indigo', g: 'office', m: (j) => ({ t: 'record', type: 'meeting', jobId: j }) },
  { k: 'po', l: 'Order materials', h: 'A PO to the supplier, emailed from Tile OS', i: FileText, c: 'cyan', g: 'office', m: (j) => ({ t: 'newpo', jobId: j }) },
  { k: 'change', l: 'Change order', h: 'The client wants something different. Height, tile, layout, extra work', i: ArrowLeftRight, c: 'violet', g: 'office', m: (j) => ({ t: 'record', type: 'change', jobId: j }) },
  { k: 'decision', l: 'Decision made', h: 'The designer, GC or client answered', i: Gavel, c: 'slate', g: 'office', m: (j) => ({ t: 'record', type: 'decision', jobId: j }) },
  { k: 'call', l: 'Call or follow-up', h: 'Spoke with someone, or no answer', i: Phone, c: 'green', g: 'office', m: (j) => ({ t: 'record', type: 'call', jobId: j }) },
  { k: 'payment', l: 'Payment received', h: 'A check or transfer came in', i: Wallet, c: 'green', g: 'office', m: (j) => ({ t: 'record', type: 'payment', jobId: j }) },
]
/** on + New these are part of another choice (their own forms stay, where they're opened from): damaged or wrong and
 *  a site question are a Problem; a call and a decision are a Note */
const FOLDED = new Set(['shortage', 'question', 'decision', 'call'])
/** what each login adds most — first in its group */
const TOP: Partial<Record<Role, string[]>> = {
  owner: ['need', 'problem', 'punch', 'task', 'note', 'meeting'],
  pm: ['need', 'problem', 'punch', 'task', 'note', 'meeting'],
  office: ['need', 'problem', 'task', 'note', 'meeting', 'po'],
  site: ['problem', 'need', 'moretile', 'punch', 'delivery', 'task', 'note', 'meeting'],
  materials: ['need', 'moretile', 'delivery', 'problem', 'po', 'task'],
  accounting: ['payment', 'task', 'note'],
  estimator: ['task', 'note', 'meeting', 'change'],
  takeoff: ['task', 'note', 'meeting'],
}
const STARTS: (Pick & { c: TileColor })[] = [
  /* one New project: it opens priced first, with Won already one tap away in the same window */
  { k: 'newreq', l: 'New project', h: 'Price it, or won already', i: FileText, c: 'blue', m: () => ({ t: 'newreq' }) },
  { k: 'newproject', l: 'New project', h: 'Price it, or won already', i: Building2, c: 'teal', m: () => ({ t: 'newreq' }) },
  { k: 'bringin', l: 'Bring in projects', h: 'From their estimates', i: Upload, c: 'teal', m: () => ({ t: 'bringin' }) },
  { k: 'newrepair', l: 'New repair', h: 'A small job or a callback', i: Wrench, c: 'orange', m: () => ({ t: 'newrepair' }) },
  { k: 'newclient', l: 'New client', h: 'A GC, a designer, an owner', i: ContactRound, c: 'violet', m: () => ({ t: 'newclient' }) },
]

/** every kind of thing you add — its name, what it's for, its icon, its color and its part — the same on + New and
 *  on its form */
export const KIND: Record<string, { l: string; h: string; i: React.ElementType; c: TileColor; g: Part }> = Object.fromEntries([...ADD.map((x) => ({ ...x, g: x.g as Part })), ...STARTS.map((x) => ({ ...x, g: 'start' as Part }))].map((x) => [x.k, { l: x.l, h: x.h, i: x.i, c: x.c, g: x.g }]))

/** one soft color per part of + New, so you know where you are at a glance: the job site warm, the paperwork blue,
 *  starting something new green. Red only for Problem. */
type Part = Group | 'start'
export const PART_TINT: Record<Part | 'bad', { bg: string; fg: string; dot: string }> = {
  site: { bg: '#fcf1de', fg: '#a2600c', dot: '#d58a14' },
  office: { bg: '#ebf1fd', fg: '#2c53c0', dot: '#3b66dc' },
  start: { bg: '#e8f7ec', fg: '#1b7443', dot: '#2a9459' },
  bad: { bg: '#fdecea', fg: '#c4311f', dot: '#d9402e' },
}
const partOf = (k: string): Part => KIND[k]?.g || 'office'

/** the phone's tile is small: a shorter name where the whole one doesn't fit */
const SHORT: Record<string, string> = { need: 'Need on site', moretile: 'More tile', question: 'Site question', po: 'PO', punch: 'Touch\u2011ups' }
/** a choice on + New: a white card with its icon in its part's soft color, every one the same size; Problem is red.
 *  A computer: the icon and the name on one line. A phone: a tile — the icon on top, the name under it, three
 *  across, every tile the same height (room for a name on two lines: "Purchase order") */
function Choice({ x, onClick }: { x: Pick & { c: TileColor }; onClick: () => void; big?: boolean }) {
  /* (Nov 26, evening) a big tile, like an app on a phone: its icon on top in its part's soft color (a problem's red),
     its name under it — whole, never cut off. Everything on one screen, nothing to scroll for */
  /* (Nov 27) one color throughout: every icon on the app's one soft blue — red only for a problem */
  const tint = PART_TINT[x.k === 'problem' ? 'bad' : 'office']
  return (
    <button type="button" onClick={onClick} title={x.h} data-new={x.k} data-part={x.k === 'problem' ? 'bad' : partOf(x.k)}
      className="group flex min-h-[5.75rem] min-w-0 flex-col items-center justify-center gap-2 rounded-xl border border-line bg-pure px-1.5 py-2.5 text-center transition duration-150 hover:-translate-y-px hover:border-[#d0d0d4] hover:shadow-[0_0.5rem_1rem_-0.75rem_rgba(20,26,36,.35)] active:translate-y-0 max-sm:min-h-[4.25rem] max-sm:gap-1 max-sm:py-1.5">
      {/* (Dec 25, Jacob: "too many colors") its icon plain, the same gray as the list's — no colored square; a problem red */}
      <span className={cn('inline-flex h-10 w-10 shrink-0 items-center justify-center max-sm:h-9 max-sm:w-9', x.k === 'problem' ? 'text-bad-600' : 'text-ink-2')} data-new-icon>
        <x.i className="h-[1.375rem] w-[1.375rem] max-sm:h-5 max-sm:w-5" strokeWidth={1.9} />
      </span>
      <span className="text-[0.84375rem] font-semibold leading-tight text-ink max-sm:text-[0.8125rem]"><span className={cn(SHORT[x.k] && 'max-sm:hidden')}>{x.l}</span>{SHORT[x.k] && <span className="sm:hidden">{SHORT[x.k]}</span>}</span>
    </button>
  )
}
/** the choices of a part: big tiles — three across on a phone, a row of five on a computer */
function ChoiceList({ list, go, attrs }: { list: (Pick & { c: TileColor })[]; go: (x: Pick) => void; attrs?: Record<string, string> }) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5" {...attrs}>
      {list.map((y) => <Choice key={y.k} x={y} onClick={() => go(y)} />)}
    </div>
  )
}

/** the same calm card for one kind, anywhere ("Log what happened" picks from these too) */
export function KindChoice({ k, onClick, big }: { k: string; onClick: () => void; big?: boolean }) {
  const x = KIND[k]
  if (!x) return null
  return <Choice x={{ k, l: x.l, h: x.h, i: x.i, c: x.c, m: () => ({ t: 'record' } as M) }} onClick={onClick} big={big} />
}

export function NewPickerModal({ level, jobId: given }: { level: number; jobId?: string }) {
  const s = useStore()
  const role = s.role
  const here = given || projectInView(useStore.getState())
  const [jobId, setJobId] = React.useState<string>(here && s.jobs[here] ? here : '')
  const job = jobId ? s.jobs[jobId] : undefined
  const ok = (x: { k: string }) => allowedFor(role, x.k)
  const top = TOP[role] || TOP.owner!
  const rank = (k: string) => { const i = top.indexOf(k); return i < 0 ? 99 : i }
  /* each part in its own place — what your login adds most first in it */
  const list = (g: Group) => ADD.filter((x) => x.g === g && ok(x) && !FOLDED.has(x.k)).sort((a, b) => rank(a.k) - rank(b.k))
  const groups = ([['site', 'At the job'], ['office', 'In the office']] as [Group, string][]).map(([g, label]) => ({ g, label, list: list(g) })).filter((x) => x.list.length)
  /* bringing in the projects that were going before Tile OS is one-time work — it's in Settings, not on + New. From a
     project (its To do's Add): only what goes on that project — no new estimate or project */
  const starts = given ? [] : STARTS.filter((x) => ok(x) && x.k !== 'bringin' && x.k !== 'newreq')
  /* each form asks for the project itself (typed) if it isn't picked here */
  const go = (x: Pick) => s.swap(x.m(jobId || undefined))
  /* (Dec 25) the same caption as everywhere (a window's Activity, the scope's floors): plain words, no capitals */
  const head = 'mb-2 flex items-center gap-2 px-0.5 text-[0.8125rem] font-semibold text-muted max-sm:mb-1.5'
  /* (one color: no colored dots before the parts' names) */
  const dot = (_p: Part) => null
  /* (Nov 26, evening) + is one way in: say it, type it or take a photo — it works out what it is and follows it
     through. (Dec 22) No shortcuts under it any more: Pick it yourself has every kind, in its groups */
  const [all, setAll] = React.useState(false)
  const every = [...groups.flatMap((x) => x.list), ...starts]
  const pick = (x: Pick) => { noteUse(role, x.k); go(x) }
  /* the ones added most, in this order, where this login may add them */
  const quick = ['task', 'po', 'moretile', 'problem'].map((k) => ADD.find((x) => x.k === k)).filter((x): x is (typeof ADD)[number] => !!x && ok(x))
  return (
    <Modal
      level={level}
      size="md"
      /* a phone: as tall as what's in it — not a tall empty sheet */
      fit
      onClose={s.close}
      title={all ? 'Pick what to add' : 'What’s going on?'}
      /* the project you're on goes with it — each form asks for one otherwise */
      sub={job ? <span className="flex flex-wrap items-center gap-x-2">For {job.name}<button type="button" onClick={() => setJobId('')} className="font-semibold text-brand-700 hover:underline" data-new-unpick>Not for this project</button></span> : undefined}
    >
      {all ? (
        <>
          <button type="button" onClick={() => setAll(false)} className="-ml-1 mb-3 inline-flex h-8 items-center gap-0.5 rounded-full pl-1 pr-3 text-[0.875rem] font-semibold text-ink-2 transition hover:bg-wash-2 hover:text-ink" data-new-back><ChevronLeft className="h-[1.125rem] w-[1.125rem]" />Back</button>
          {groups.map((x, i) => (
            <section key={x.g} className={cn(i > 0 && 'mt-4 max-sm:mt-2.5')} data-new-group={x.g}>
              <div className={head}>{dot(x.g)}{x.label}</div>
              <ChoiceList list={x.list} go={pick} />
            </section>
          ))}
          {starts.length > 0 && (
            <section className="mt-4 max-sm:mt-2.5" data-new-group="start">
              <div className={head}>{dot('start')}Start something new</div>
              <ChoiceList list={starts} go={pick} />
            </section>
          )}
        </>
      ) : (
        <>
          {/* (Dec 22, Jacob: "when you press new, now that the system calculates what type of task it is, do you really
              need all the options, or it's just one option and the system gives you the options?") one way in: say it,
              type it, or a photo — it works out what it is (a to-do, a problem, something to bring, a meeting,
              touch-ups) and asks only what that needs. Picking it yourself is one quiet line under it */}
          <SayItBar jobId={jobId || undefined} big />
          <p className="mt-3 px-1 text-[0.875rem] leading-snug text-muted" data-new-says>It works out what it is: a to-do, a problem, something to bring, a meeting or touch-ups. Then it asks only what that needs.</p>
          {/* (Dec 24, 22:05, Jacob: "ordering material… you have to go to tile and materials… that makes no sense") what's
              added most, one tap each — an order of materials or tile right here; everything else under them */}
          {quick.length > 0 && (
            <div className="mt-3 overflow-hidden rounded-[1.125rem] bg-pure shadow-[0_1px_2px_rgba(35,30,20,.05),0_0_0_1px_rgba(35,30,20,.045)]" data-new-quick>
              {quick.map((x) => (
                <button key={x.k} type="button" onClick={() => pick(x)} className="flex min-h-12 w-full items-center gap-3 border-t border-line-2 px-4 text-left text-[0.9375rem] font-medium text-ink transition first:border-t-0 hover:bg-wash/60" data-new-quick-pick={x.k}>
                  <x.i className="h-[1.125rem] w-[1.125rem] shrink-0 text-ink-2" strokeWidth={2} />
                  <span className="min-w-0 flex-1">{x.l}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
                </button>
              ))}
            </div>
          )}
          {every.length > 0 && (
            <button type="button" onClick={() => setAll(true)} className="mt-2 flex min-h-11 w-full items-center gap-2 rounded-xl px-4 text-left text-[0.9375rem] font-medium text-ink-2 transition hover:text-ink" data-new-more>
              <span className="flex-1">Everything else</span><ChevronRight className="h-4 w-4 text-faint" />
            </button>
          )}
        </>
      )}
    </Modal>
  )
}

