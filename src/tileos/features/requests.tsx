/* Something needed on the job — thinset, grout, a blade, trim. Whoever's there asks for it in one window; it lands on
 * the list of whoever brings it and stays there until it's dropped off. "On my way" and "Dropped off" are one tap each,
 * and the one who asked hears both, with a pop-up and in the inbox. */
import * as React from 'react'
import { Truck, PackageCheck, X, Check } from 'lucide-react'
import { useStore, newTask, addHist, meOf, NOW, type Store } from '@/tileos/store'
import { Button, TextInput, TextArea, Avatar } from '@/tileos/components/ui/core'
import { Modal, Menu, MenuItem, MenuLabel, MenuSep } from '@/tileos/components/ui/overlay'
import { SearchSelect } from '@/tileos/components/ui/select'
import { notInItems, metalText, type MetalSpec } from '@/tileos/data/catalog'
import { MetalPicker } from './metalpick'
import { FormHead, FormRow, ProjectField, WhoWhen, PhotoButton } from './formkit'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, type PersonKey, type Role } from '@/tileos/data/model'
import { isoFromLabel, labelFromIso, TODAY } from '@/tileos/lib/today'
import { matBy } from './flows'
import { insidePeople, fieldPeople } from './steps-ui'
import { WinTile } from './winhead'
import { askDelete } from '@/tileos/components/ui/sure'
import { keepFiles } from '@/tileos/lib/files'
import type { Task } from '@/tileos/data/work'

const S = () => useStore.getState()
const me = () => meOf(S().role)
const ROLE_OF: Partial<Record<string, Role[]>> = { ys: ['owner', 'pm'], yakov: ['site'], office: ['office'], estimator: ['estimator'], takeoff: ['takeoff'], materials: ['materials'], accounting: ['accounting'] }
const rolesOf = (s: Pick<Store, 'team'>, p: PersonKey): Role[] => { const m = s.team.find((x) => x.key === p); return m ? [m.role] : ROLE_OF[p] || ['owner'] }

/** ask for something on site: it goes on the list of whoever brings it */
export function askFor(o: { jobId: string; what: string; when: string; who: PersonKey; note?: string; photo?: string }) {
  const s = S()
  const j = s.jobs[o.jobId]
  const by = me()
  const due = labelFromIso(isoFromLabel(o.when) || TODAY) || 'Today'
  s.commit((st) => {
    newTask(st, {
      jobId: o.jobId, title: `Bring to ${j?.name || 'the site'}: ${o.what}`, detail: [o.note, `${PEOPLE[by]?.name || 'Someone'} asked for it`].filter(Boolean).join(' · '),
      type: 'Materials', owner: o.who, for: rolesOf(st, o.who), by, followers: o.who === by ? [] : [by], state: 'now', due, tone: 'warn',
      req: { what: o.what, trip: 'asked' }, where: j?.address, log: [{ date: NOW, who: by, text: `Asked for ${o.what} · by ${due}` }],
    } as Partial<Task> & { jobId: string; title: string })
    if (o.who !== by) st.notices.unshift({ id: 'nr' + Date.now(), jobId: o.jobId, text: `${PEOPLE[by]?.short || 'Someone'} needs ${o.what} at ${j?.name || 'the site'} · by ${due}`, when: 'Just now', kind: 'material', unread: true, for: [o.who] })
    addHist(st, o.jobId, { who: by, kind: 'material', title: `Asked for ${o.what}`, detail: `${PEOPLE[o.who]?.short || 'Someone'} brings it · by ${due}` })
  }, o.who === by ? 'On your list' : `Asked · ${PEOPLE[o.who]?.short || 'they'} brings it`, { tone: o.who === by ? undefined : 'wait', sub: `${o.what} · by ${due}. It stays on the list until it’s dropped off.`, to: o.who === by ? undefined : [{ who: o.who, what: `Bring ${o.what}` }], close: true })
}
/** on the way: the one who asked hears it */
export function onTheWay(id: string) {
  const s = S()
  const t = s.tasks.find((x) => x.id === id)
  if (!t?.req) return
  const j = s.jobs[t.jobId]
  s.commit((st) => {
    const x = st.tasks.find((y) => y.id === id)!
    x.req = { ...x.req!, trip: 'onway', at: NOW }
    ;(x.log ||= []).push({ date: NOW, who: me(), text: 'On the way' })
    if (x.by && x.by !== me()) st.notices.unshift({ id: 'nw' + Date.now(), jobId: x.jobId, text: `On the way · ${x.req.what} to ${j?.name || 'the site'} · ${PEOPLE[me()]?.short || 'someone'}`, when: 'Just now', kind: 'material', unread: true, open: { t: 'task', id }, for: [x.by] })
  }, 'On the way', { sub: t.by && t.by !== me() ? `${PEOPLE[t.by]?.short} knows it’s coming.` : undefined, undo: false })
}

/* ---------------- the window: the same frame as every + New ----------------
 * Project (typed) · What do you need (each thing its own line — tap a common one and it's a line with how many, or type
 * it or say it) · Who brings it and by when (two dropdowns) · a note. A photo from the button at the bottom. */
const QUICK: [string, string, string][] = [['Thinset', 'bag', 'bags'], ['Grout', 'bag', 'bags'], ['Spacers', 'box', 'boxes'], ['Leveling clips', 'bag', 'bags'], ['Saw blade', 'blade', 'blades'], ['Sponges', 'pack', 'packs'], ['Caulk', 'tube', 'tubes']]
type NeedLine = { id: string; text: string; qty?: number; unit?: [string, string] }
let lineN = 0
/** a line as said in the request: "2 bags thinset", or what was typed */
export const needWords = (l: NeedLine) => (l.qty && l.unit && l.unit[0] ? `${l.qty} ${l.qty === 1 ? l.unit[0] : l.unit[1]} ${l.text.toLowerCase()}` : l.qty && l.qty > 1 ? `${l.qty} × ${l.text}` : l.text)
export function NeedModal({ jobId: j0, level }: { jobId?: string; level: number }) {
  const s = useStore()
  const [jobId, setJobId] = React.useState(j0 || '')
  const [lines, setLines] = React.useState<NeedLine[]>([])
  const [photos, setPhotos] = React.useState<File[]>([])
  const job = jobId ? s.jobs[jobId] : undefined
  /* picked, not typed: the usual things and every material in Items — and anything else added by hand. Whoever asks
     brings it, today (the admin can hand it to someone else or move the day from the task) */
  const add = (text: string, unit?: [string, string]) => setLines((l) => {
    const had = l.find((x) => x.text === text)
    return had ? l.map((x) => (x === had ? { ...x, qty: (x.qty || 1) + 1 } : x)) : [...l, { id: 'nl' + ++lineN, text, qty: 1, unit: unit || ['', ''] }]
  })
  const plural = (u: string) => (!u ? '' : /s$/.test(u) ? u : /x$|ch$|sh$/.test(u) ? u + 'es' : u === 'pc' ? 'pcs' : u + 's')
  /* every material in Items, then the list's thinsets, grouts and waterproofing (Laticrete 254, 253…) */
  const mats = [...s.items.filter((i) => i.type === 'material'), ...notInItems(s.items)]
  const options = [
    ...QUICK.map(([name, one]) => ({ key: 'q:' + name, label: name, hint: `by the ${one}` })),
    { key: 'metal', label: 'Metal edge', hint: 'Pick the profile, the finish and the size' },
    ...mats.map((i) => ({ key: 'i:' + i.id, label: i.name, hint: [i.pack, i.usedFor].filter(Boolean).join(' · ') || undefined })),
  ]
  const pick = (key: string) => {
    if (key === 'metal') { setMetal({ profile: '', finish: '' }); return }
    if (key.startsWith('q:')) { const q = QUICK.find((x) => x[0] === key.slice(2)); if (q) add(q[0], [q[1], q[2]]); return }
    const it = mats.find((i) => i.id === key.slice(2))
    if (it) add(it.name, [it.unit, plural(it.unit)])
  }
  /* a metal: the profile, the finish, the size, the piece — tapped, not typed */
  const [metal, setMetal] = React.useState<MetalSpec | null>(null)
  const metalOk = !!metal?.profile && !!metal.finish && !!metal.size
  const ok = !!jobId && lines.length > 0
  const send = async () => {
    if (!ok) return
    if (photos.length) await keepFiles(jobId, photos, 'photo', { quiet: true })
    askFor({ jobId, what: lines.map(needWords).join(' · '), when: 'Today', who: me(), note: photos.length ? `${photos.length} photo${photos.length === 1 ? '' : 's'} with the project` : undefined })
  }
  return (
    <Modal level={level} size="md" onClose={s.close} title="Need something on site"
      header={<FormHead k="need" kicker={job && j0 ? job.name : undefined} />}
      bodyClass="px-6 py-5 max-sm:px-4"
      footer={<><PhotoButton photos={photos} onAdd={(f) => setPhotos((p) => [...p, ...f])} /><span className="truncate text-[0.8125rem] text-muted max-sm:hidden">On your list for today</span><div className="ml-auto" aria-hidden /><Button variant="primary" icon={<Truck />} disabled={!ok} onClick={() => void send()}>Add it</Button></>}>
      {!j0 && <FormRow label="Project"><ProjectField value={jobId} onChange={setJobId} keep={(j) => !['request', 'estimating', 'proposal', 'followup'].includes(j.stage)} autoFocus /></FormRow>}
      <FormRow label="What do you need?">
        {metal && (
          <div className="mt-2.5 rounded-[0.75rem] border border-line bg-wash p-3.5" data-need-metal-pick>
            <MetalPicker value={metal} onChange={setMetal} pieces />
            <div className="mt-3 flex items-center gap-2 border-t border-line-2 pt-3">
              <span className="min-w-0 flex-1 truncate text-[0.8125rem] text-ink-2">{metal.profile ? metalText(metal, { piece: true }) : 'Pick the profile, the finish and the size'}</span>
              <Button size="sm" variant="primary" disabled={!metalOk} onClick={() => { add(metalText(metal, { piece: true }), ['piece', 'pieces']); setMetal(null) }} data-need-metal-add>Add it</Button>
            </div>
          </div>
        )}
        <div>
          <SearchSelect label="What do you need" value="" placeholder="Thinset, grout, a saw blade" options={options} onChange={pick} onCreate={(t) => { const x = t.trim(); if (x.length > 1) add(x) }} createLabel={(t) => `Add “${t}”`} search width={380} />
        </div>
        {lines.length > 0 && (
          <div className="mt-3 overflow-hidden rounded-[0.625rem] border border-line" data-need-lines>
            {lines.map((l) => (
              <div key={l.id} className="flex min-h-11 items-center gap-2 border-t border-line-2 px-3 py-1 first:border-t-0" data-need-line={l.text}>
                <span className="min-w-0 flex-1 truncate text-[0.875rem] font-medium text-ink">{l.text}</span>
                <span className="inline-flex h-8 items-center rounded-lg border border-line">
                  <button type="button" aria-label={`Fewer ${l.text}`} onClick={() => setLines((x) => x.map((y) => (y.id === l.id ? { ...y, qty: Math.max(1, (y.qty || 1) - 1) } : y)))} className="h-full w-8 text-[1rem] text-ink-2 hover:bg-wash">−</button>
                  <span className="min-w-[4.5rem] text-center text-[0.8125rem] font-semibold tnum text-ink">{l.qty}{l.unit && l.unit[0] ? ` ${l.qty === 1 ? l.unit[0] : l.unit[1]}` : ''}</span>
                  <button type="button" aria-label={`More ${l.text}`} onClick={() => setLines((x) => x.map((y) => (y.id === l.id ? { ...y, qty: (y.qty || 1) + 1 } : y)))} className="h-full w-8 text-[1rem] text-ink-2 hover:bg-wash">+</button>
                </span>
                <button type="button" aria-label={`Delete ${l.text}`} onClick={() => askDelete(`Delete ${l.text}?`, () => setLines((x) => x.filter((y) => y.id !== l.id)))} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-faint hover:bg-bad-50 hover:text-bad-600"><X className="h-4 w-4" /></button>
              </div>
            ))}
          </div>
        )}
      </FormRow>
    </Modal>
  )
}

/** the two buttons on a request: On my way, Dropped off */
export function TripButtons({ t, size = 'sm', onDone }: { t: Task; size?: 'sm' | 'md' | 'tile'; onDone?: () => void }) {
  /* in a list row: one button, the same size as every row's — the next thing to say (on my way, then dropped off) */
  if (size === 'sm') {
    return t.req?.trip !== 'onway'
      ? <Button size="sm" className={ROW_BTN} icon={<Truck />} onClick={(e) => { e.stopPropagation(); onTheWay(t.id) }}>On my way</Button>
      : <DroppedButton t={t} row onDone={onDone} />
  }
  const going = t.req?.trip === 'onway'
  /* (Dec 1) in a window: big tiles under its name — Dropped off first (blue), then On my way */
  if (size === 'tile') {
    return (
      <>
        <DroppedButton t={t} tile onDone={onDone} />
        {!going && <WinTile icon={<Truck />} onClick={(e) => { e.stopPropagation(); onTheWay(t.id) }} data-trip-onway>On my way</WinTile>}
      </>
    )
  }
  /* in a window's bottom bar: two real buttons, side by side (a phone: half each) */
  return (
    <>
      {!going && <Button icon={<Truck />} onClick={(e) => { e.stopPropagation(); onTheWay(t.id) }} data-trip-onway>On my way</Button>}
      <DroppedButton t={t} onDone={onDone} />
    </>
  )
}

/** (Dec 1) something brought to be put in ("2 master saddles · get and install"): what's to be installed — else nothing */
export function installOf(t: Task): string | undefined {
  const words = [t.req?.what, t.title, t.detail].filter(Boolean).join(' · ')
  if (!/\binstall/i.test(words)) return undefined
  const what = (t.req?.what || t.title.replace(/^Bring to [^:]+:\s*/i, ''))
    .replace(/[\s,.;·-]*\b(?:and\s+)?(?:get(?:\s+(?:it|them))?\s+(?:and\s+)?)?(?:install(?:ed)?|put (?:it|them) in)\b.*$/i, '')
    .replace(/^(?:get|pick up|bring)\s+/i, '')
    .trim()
  return what || undefined
}
/** dropped off, and who puts it in: a to-do for them, today ("Install 2 master saddles") — one pop-up says both */
function droppedThen(id: string, what: string, who: PersonKey) {
  const st = S()
  const by = me()
  const t0 = st.tasks.find((x) => x.id === id)
  if (!t0) return
  st.commit((s) => {
    const t = s.tasks.find((x) => x.id === id)
    if (!t) return
    t.state = 'done'
    t.doneAt = 'Just now'
    t.doneOn = TODAY
    t.result = `Dropped off · ${who === by ? 'you install' : `${PEOPLE[who]?.short || 'they'} installs`} it`
    ;(t.log ||= []).push({ date: NOW, who: by, text: `Dropped off · install: ${PEOPLE[who]?.short || who}` })
    const job = s.jobs[t.jobId]
    if (t.jobId) addHist(s, t.jobId, { who: by, kind: 'material', title: `Dropped off · ${t.req?.what || what}`, detail: `${PEOPLE[who]?.short || 'Someone'} installs it` })
    const n = newTask(s, { jobId: t.jobId, title: `Install ${what}`, owner: who, for: rolesOf(s, who), due: 'Today', type: 'Field', log: [{ date: NOW, who: by, text: 'Created · it’s there, dropped off' }] })
    /* the one who asked hears it's there; whoever installs it hears it's on their list */
    const hear = [t.by, t.owner].filter((p): p is PersonKey => !!p && p !== by && p !== who)
    if (hear.length) s.notices.unshift({ id: 'nt' + Date.now(), jobId: t.jobId, text: `Dropped off · ${t.req?.what || what}${job ? ` at ${job.name}` : ''} · ${PEOPLE[by]?.short || 'someone'}`, when: 'Just now', kind: 'material', unread: true, open: { t: 'task', id: t.id }, for: Array.from(new Set(hear)) })
    if (who !== by) s.notices.unshift({ id: 'ng' + Date.now(), jobId: t.jobId, text: `New from ${PEOPLE[by]?.short || 'the office'}: Install ${what}`, when: 'Just now', kind: 'field', unread: true, open: { t: 'task', id: n?.id || '' }, for: [who] })
  }, 'Dropped off', { tone: 'done', sub: `Install ${what} is on ${who === by ? 'your' : `${PEOPLE[who]?.short || 'their'}’s`} Today.` })
}
/** Dropped off — when it's to be put in too, it asks who installs it (whoever asked for it first): that's on their
 *  Today. Nothing to put in: one tap, done */
export function DroppedButton({ t, row, tile, onDone }: { t: Task; row?: boolean; /** (Dec 1) the main tile in a window */ tile?: boolean; onDone?: () => void }) {
  const s = useStore()
  const what = installOf(t)
  const done = () => { s.completeTask(t.id); onDone?.() }
  const button = (attrs: Record<string, unknown>) => row
    ? <Button size="sm" className={ROW_BTN} icon={<PackageCheck />} data-row-act="dropped" {...attrs}>Dropped off</Button>
    : tile ? <WinTile main menu={!!what} icon={<PackageCheck />} data-trip-dropped {...attrs}>Dropped off</WinTile>
      : <Button variant="primary" className="max-sm:flex-1" icon={<PackageCheck />} data-trip-dropped {...attrs}>Dropped off</Button>
  if (!what) return button({ onClick: (e: React.MouseEvent) => { e.stopPropagation(); done() } })
  const mine = me()
  const people = Array.from(new Set([t.by, ...fieldPeople(s, s.jobs[t.jobId]), mine].filter((p): p is PersonKey => !!p && !!PEOPLE[p])))
  return (
    <Menu align={tile ? 'start' : 'end'} width={260} trigger={button({ onClick: (e: React.MouseEvent) => e.stopPropagation(), 'data-install-ask': '' })}>
      <MenuLabel>Who installs it?</MenuLabel>
      {people.map((p) => <MenuItem key={p} icon={<Avatar who={p} size={22} />} hint={p === t.by && p !== mine ? 'Asked for it' : undefined} onSelect={() => { droppedThen(t.id, what, p); onDone?.() }} data-install-who={p}>{p === mine ? 'Me' : PEOPLE[p].short}</MenuItem>)}
      <MenuSep />
      <MenuItem icon={<Check className="h-4 w-4" />} onSelect={done} data-install-none>Just dropped off</MenuItem>
    </Menu>
  )
}
/** every button at the end of a list row: one size and look — Done, Dropped off, Send update, Open it, all the same width
 *  (a long label is cut short rather than making its button wider) */
/** the one button on a Today row: the same width on every row, and light — the page isn't a wall of boxes */
export const ROW_BTN = 'h-8 max-w-[14rem] shrink-0 justify-center overflow-hidden whitespace-nowrap px-3 text-[0.8125rem] font-semibold text-ink'
