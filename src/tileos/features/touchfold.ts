/* (Dec 10, Jacob: "If this job is in touch-ups already, then everything should be touch-up. It shouldn't be to-do. It
 * should be one list. I can send it to him and knock it out") — a project at its touch-ups has ONE list of work: the
 * touch-ups. A plain to-do on it — work, "Tile the basement, main foyer column" — goes on that list: its words, its
 * photos, its day; whoever does the others does it (else the project's installer). The to-do itself goes (the project's
 * history says where). A call, a meeting, a problem, the GC, an order, waiting on someone — those stay to-dos.
 * The same rule wherever the to-do comes from (+ Add, + New, the robot, a project moved to its touch-ups, the ones
 * already there): watchTouchFold. */
import { useStore, meOf, addHist, isRequest, type Store } from '@/tileos/store'
import { PEOPLE, type Job, type PersonKey } from '@/tileos/data/model'
import type { Task } from '@/tileos/data/work'
import { TOUCH_WORDS } from './todokinds'
import { catOfWords } from './cats'
import { isGc } from './gcwait'
import { openTouchList, putTouchups } from './punch'
import { installerOf } from './upcoming'

/** a project at its touch-ups: what's added to it is a touch-up */
export const atTouchups = (job?: Pick<Job, 'stage'> | null) => job?.stage === 'punch'
/** what an installer does — the first word of the words, or of the part after the room ("Lobby. Regrout the corner") */
const WORK = /(?:^|[.:;—–]\s*|\s-\s)(?:re-?)?(?:tile|install|set(?!\s+up)|grout|caulk|seal|place|lay|level|float|patch|fix|repair|replace|clean|polish|buff|scrape|cut|trim|finish|complete|redo|touch\s?-?\s?up|remove|take\s+out|rip\s+out|demo|chip|skim|prime|waterproof|shim|adjust|align|straighten|glue|cover|board|sand|paint|wipe|wash)\b/i
/** the office's work, whatever the verb ("Finish the estimate", "Fix the invoice", "Cut the PO") */
const OFFICE = /\b(?:invoices?|estimates?|quotes?|price|pricing|proposal|bills?|payments?|deposit|po|purchase order|paperwork|contract|e-?mail|calls?|meetings?|schedule|layouts?|plans|drawings?|takeoff|permit|insurance|w-?9|certificates?|gc)\b/i
/** a to-do that's work on site — the kind that belongs on the touch-ups once its project is there: its words say an
 *  installer's work ("Tile the basement, main foyer column", "Regrout…", "Replace…", "Caulk…" — never a call, an
 *  order, a visit, a bill, the paperwork), it's nothing of its own (a problem, the GC's, something to bring, waiting,
 *  a step, a meeting, for everyone, repeating, urgent, about the touch-ups themselves, put in another part by hand) —
 *  and it isn't someone else's: an installer's to-do, or one someone made for himself. One given to the site manager
 *  ("Install 2 master saddles" on Yakov's list) stays his */
export function isTouchWork(s: Pick<Store, 'punch'>, t: Task): boolean {
  if (t.state !== 'now' || t.urgent || t.everyone || t.repeat || t.meet || t.tone === 'bad') return false
  if ((t.step && !t.step.startsWith('*:')) || (t.action && t.action.kind !== 'open-job')) return false
  if (isRequest(t) || isGc(t) || /^waiting (for|on)\b/i.test(t.title) || TOUCH_WORDS.test(t.title)) return false
  if (['Money', 'Pricing', 'Schedule', 'Changes'].includes(t.type)) return false
  if (t.cat && t.cat !== 'do') return false
  if (s.punch.some((p) => p.taskId === t.id)) return false
  if (!PEOPLE[t.owner]?.crew && t.givenBy && t.givenBy !== t.owner) return false
  return WORK.test(t.title) && !OFFICE.test(t.title) && catOfWords(t.title) === 'do'
}
/** the to-dos on projects at their touch-ups that go on the list */
export const toFold = (s: Pick<Store, 'tasks' | 'jobs' | 'punch'>) => s.tasks.filter((t) => !!t.jobId && atTouchups(s.jobs[t.jobId]) && isTouchWork(s, t))
/** who'd do a touch-up put on a project's list now: the one who has the others, else the project's installer */
export function touchDoer(s: Store, jobId: string): PersonKey | undefined {
  const list = openTouchList(s, jobId)
  const fromList = list ? s.punch.find((p) => p.taskId === list.id && p.status !== 'verified' && p.owner)?.owner : undefined
  const job = s.jobs[jobId]
  const crew = job ? (installerOf(s, job) || job.crew) as PersonKey | undefined : undefined
  return fromList || (crew && PEOPLE[crew] ? crew : undefined)
}

/** words as they'd be compared: no case, no marks, no "the" */
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\b(?:the|a|an)\b/g, ' ').replace(/\s+/g, ' ').trim()
/** (Dec 13, Jacob: "Yakov has separate tasks and touch-ups at some addresses… some things should be combined") — the
 *  open touch-up on the project that already says what the to-do says ("Regrout the lobby corner" twice, or "Lobby" +
 *  "Regrout the corner" and "Lobby. Regrout the corner"): one thing, not two */
export function touchTwin(st: Pick<Store, 'punch'>, t: Pick<Task, 'jobId' | 'title'>) {
  const w = plain(t.title)
  if (!w) return undefined
  return st.punch.find((p) => p.jobId === t.jobId && p.status !== 'verified' && (plain(p.text) === w || (p.where && p.where !== 'To place' && plain(`${p.where} ${p.text}`) === w)))
}

/** one to-do onto its project's touch-ups, in a change already going on — the touch-up's id (the same on every device:
 *  two of them doing it at once make one, not two) */
export function foldTask(st: Store, t: Task): string {
  const id = `pu-fold-${t.id}`
  if (st.punch.some((p) => p.id === id)) { st.tasks = st.tasks.filter((x) => x.id !== t.id); return id }
  /* already on the list in its own words: the to-do joins it (its photos, its day, its note) */
  const twin = touchTwin(st, t)
  if (twin) {
    if (t.media?.length) twin.media = [...new Set([...(twin.media || []), ...t.media])]
    if (t.due && !twin.due && t.due !== 'Today') twin.due = t.due
    if (!twin.owner && PEOPLE[t.owner]?.crew) twin.owner = t.owner
    const notes = (t.log || []).filter((l) => (l as { note?: boolean }).note).map((l) => l.text)
    if (notes.length && !twin.note) twin.note = notes[notes.length - 1]
    st.tasks = st.tasks.filter((x) => x.id !== t.id)
    addHist(st, t.jobId, { who: meOf(st.role), kind: 'field', title: `One touch-up now · ${twin.text}`, detail: 'It was a to-do too, in the same words. Now it’s one' })
    return twin.id
  }
  putTouchups(st, t.jobId, [{ where: 'To place', text: t.title }], [id])
  const p = st.punch.find((x) => x.id === id)
  if (p) {
    /* an installer's own to-do: his touch-up (whoever does the others does one someone made for himself) */
    if (PEOPLE[t.owner]?.crew) p.owner = t.owner
    if (t.media?.length) p.media = [...(p.media || []), ...t.media]
    if (t.due && !p.due && t.due !== 'Today') p.due = t.due
    /* a note written on the to-do stays with it */
    const notes = (t.log || []).filter((l) => (l as { note?: boolean }).note).map((l) => l.text)
    if (notes.length && !p.note) p.note = notes[notes.length - 1]
  }
  st.tasks = st.tasks.filter((x) => x.id !== t.id)
  addHist(st, t.jobId, { who: meOf(st.role), kind: 'field', title: `On the touch-ups now · ${t.title}`, detail: 'It was a to-do. The project is at its touch-ups: one list' })
  return id
}

/** every to-do that belongs on the touch-ups, put there — quietly (no pop-up over what someone's doing: it's on the
 *  list, and the project's history says so). How many */
export function foldAll(): number {
  const s = useStore.getState()
  const n = toFold(s).length
  if (n) s.commit((st) => { toFold(st).forEach((t) => foldTask(st, t)) }, undefined, { undo: false })
  return n
}

/** watches for them: the ones there when the app opens, a project moved to its touch-ups, a to-do added to one */
let watching = false
export function watchTouchFold() {
  if (watching) return
  watching = true
  const role = () => useStore.getState().role
  const check = () => { if (!['crew', 'client', 'accounting'].includes(role())) foldAll() }
  let t: ReturnType<typeof setTimeout> | null = setTimeout(() => { t = null; check() }, 2500)
  useStore.subscribe((st, prev) => {
    if ((st.tasks !== prev.tasks || st.jobs !== prev.jobs) && !t) t = setTimeout(() => { t = null; check() }, 900)
  })
}

/** (the new to-do form, at a project's touch-ups) the words go straight on the list — no to-do first; by whoever does
 *  the others, or the installer picked. Its id */
export function addAsTouchup(jobId: string, text: string, doer?: PersonKey): string {
  const id = `pu-new-${Date.now().toString(36)}`
  const s = useStore.getState()
  const who = doer || touchDoer(s, jobId)
  s.commit((st) => {
    putTouchups(st, jobId, [{ where: 'To place', text }], [id])
    const p = st.punch.find((x) => x.id === id)
    if (p && who && PEOPLE[who]?.crew) p.owner = who
  }, 'On the touch-ups', { sub: `${s.jobs[jobId]?.name} is at its touch-ups: one list${who ? `. ${PEOPLE[who]?.short} does it with the others` : ''}.` })
  return id
}
