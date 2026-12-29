/* The v8 flows: estimates → projects, the installer PO loop, materials from the estimate,
 * tile selection, recurring tasks and the daily crew report. Every step logs itself with a link to its record. */
import { tell } from './qbnews'
import { SURFACES, SCOPE_NAME, floorName } from '@/tileos/data/areas'
import { useStore, addHist, newTask, closeTasks, NOW, meOf, repeatTask, clockNow, toTrash, LOAD_HEALS, type Store } from '@/tileos/store'
import type { PersonKey, Role, Job } from '@/tileos/data/model'
import { fmtMoney, PEOPLE, PRICING_STAGES } from '@/tileos/data/model'
import type { Room } from '@/tileos/data/jobs'
import { tileOf, hasTile, sfFor } from '@/tileos/data/jobs'
import { METHODS, type MethodKey } from '@/tileos/data/takeoff'
import { curRev, revTotal, teamOf, type Estimate, type EstLine } from '@/tileos/data/estimates'
import type { IPO, IPOLine } from '@/tileos/data/field'
import type { POLine } from '@/tileos/data/work'
import { nextPO } from '@/tileos/lib/utils'
import { giveTo } from './estflow'
import { peopleOn, namesOf, rolesOf, estSteps } from './estpeople'
import { matBy, matFor, startJob } from './flows'
import { realOwner, siteOf } from './steps'
import { mailLive, emailCrewList } from './mailout'
import { REAL } from '@/tileos/lib/save'
import { poFromEstimates, jobEsts, sameWork, blankPO } from './poest'
import { skipPO, letGo, keepWork } from './podraft'
import { showPop } from '@/tileos/lib/pop'
import { qbLive, pushEstimate } from './qbsync'
import { shiftText, labelFromIso, workday, addDays, dayShort, TODAY } from '@/tileos/lib/today'
import { crewSnap, slimSent, type KeptMove } from '@/tileos/lib/crewmail'
import { headParts } from '@/lib/estheads'

const S = () => useStore.getState()
const me = () => meOf(S().role)
const L = (who: PersonKey, text: string) => ({ date: NOW, time: clockNow(), who, text })
let lid = 900
/** new estimate line numbers carry on after the saved ones */
export const seedLines = (n: number) => { if (n > lid) lid = n }
/** the login each person works under — where their follow-ups show up */
const FOL_ROLE: Partial<Record<PersonKey, Role>> = { ys: 'owner', office: 'office', estimator: 'estimator', takeoff: 'takeoff', yakov: 'site', materials: 'materials', accounting: 'accounting' }

/* ================= estimates ================= */
export const estOf = (s: { estimates: Estimate[] }, jobId: string) => s.estimates.find((e) => e.jobId === jobId)

export function estEditLines(estId: string, fn: (lines: EstLine[]) => EstLine[]) {
  S().commit((s) => {
    const e = s.estimates.find((x) => x.id === estId)
    if (!e) return
    const r = curRev(e)
    if (r.status !== 'draft') return
    r.lines = fn(r.lines)
    if (e.status === 'request' && r.lines.length) {
      e.status = 'estimating'
      e.step = 'takeoff'
    }
  })
}
export const newLine = (area: string, itemId: string, qty: number, rate: number, surface?: string): EstLine => ({ id: 'el' + ++lid, area, itemId, qty, rate, ...(surface ? { surface } : {}) })

export function estStart(estId: string, who: PersonKey = 'estimator') {
  S().commit((s) => {
    const e = s.estimates.find((x) => x.id === estId)
    if (!e) return
    e.status = 'estimating'
    e.estimator = who
    e.log.push(L(me(), `Estimating started · ${PEOPLE[who].name}`))
    const j = s.jobs[e.jobId]
    if (j && PRICING_STAGES.includes(j.stage)) j.stage = 'estimating'
    addHist(s, e.jobId, { who: me(), kind: 'pricing', title: `Estimating started · ${e.id}`, ref: { t: 'estimate', id: e.id } })
  }, 'Estimating started')
}

/** (Dec 27) written here and saved in QuickBooks, not sent yet: it's priced, and from now on it's QuickBooks' estimate on
 *  the list. Nobody has it on their Today any more */
export function estInQb(estId: string, est: { id: string; doc?: string; customerId: string; total: number }, sync: string) {
  S().commit((s) => {
    const e = s.estimates.find((x) => x.id === estId)
    if (!e) return
    const j = s.jobs[e.jobId]
    e.revs.forEach((r) => { if (r.status === 'sent') r.status = 'superseded' })
    curRev(e).status = 'sent'
    e.status = 'sent'
    e.step = undefined
    e.backTo = undefined
    e.qb = { ...(e.qb || {}), id: est.id, sync, doc: est.doc, customerId: est.customerId, at: new Date().toISOString(), error: undefined }
    e.log.push(L(me(), `In QuickBooks${est.doc ? ` as #${est.doc}` : ''} · ${fmtMoney(est.total)}`))
    if (j) {
      if (PRICING_STAGES.includes(j.stage)) { j.stage = 'followup'; j.headline = 'Estimate in QuickBooks' }
      /* surely this job's, whatever its name is there */
      j.qb = { ...(j.qb || {}), ids: Array.from(new Set([...(j.qb?.ids || []), est.id])) }
    }
    closeTasks(s, s.tasks.filter((t) => t.jobId === e.jobId && t.state !== 'done' && (t.type === 'Pricing' || t.action?.kind === 'estimate:' + e.id)).map((t) => t.id), 'Estimate in QuickBooks')
    addHist(s, e.jobId, { who: me(), kind: 'pricing', title: `Estimate${est.doc ? ` #${est.doc}` : ''} is in QuickBooks · ${fmtMoney(est.total)}`, ref: { t: 'estimate', id: e.id } })
  }, undefined, { undo: false })
}

export function estSend(estId: string, o: { /** QuickBooks has it and emailed it: only the follow-up is left */ there?: boolean } = {}) {
  const e0 = S().estimates.find((x) => x.id === estId)
  if (!e0) return
  const r0 = curRev(e0)
  const total = revTotal(r0)
  const team = teamOf(e0)
  /* who follows up — one or more people, the first leads */
  const fols = peopleOn(S(), e0, 'follow')
  const fol = fols[0] || team.follow
  /* the follow-up lands a few work days out */
  const fu = labelFromIso(workday(addDays(TODAY, S().rules.followDays ?? 3)))
  S().commit((s) => {
    const e = s.estimates.find((x) => x.id === estId)!
    e.revs.forEach((r) => {
      if (r.status === 'sent') r.status = 'superseded'
    })
    const r = curRev(e)
    r.status = 'sent'
    r.sentOn = NOW
    e.status = 'sent'
    e.followUp = fu
    e.log.push(L(me(), `Revision ${r.n} sent · ${fmtMoney(total)}`))
    const j = s.jobs[e.jobId]
    if (j) {
      if (PRICING_STAGES.includes(j.stage)) j.stage = 'followup'
      j.keyDate = { label: 'Sent', value: NOW }
      j.next = { text: `Follow up on revision ${r.n}`, owner: fol, due: fu }
      j.headline = `Revision ${r.n} sent today`
      j.status = 'ok'
    }
    const p = s.pricing[e.jobId]
    if (p) {
      p.revs.forEach((x) => { if (x.status === 'Sent') x.status = 'Superseded' })
      p.revs = p.revs.filter((x) => x.r !== 'R' + r.n)
      p.revs.push({ r: 'R' + r.n, date: NOW, amount: total, status: 'Sent', what: r.what })
      p.nextFollowUp = fu
    }
    closeTasks(s, s.tasks.filter((t) => t.jobId === e.jobId && t.state !== 'done' && t.type === 'Pricing').map((t) => t.id), 'Estimate sent')
    if (!(s.rules.autoOff || []).includes('est-followup')) newTask(s, { jobId: e.jobId, title: `Follow up on ${e.qb?.doc ? `estimate #${e.qb.doc}` : e.id} · ${j?.name}`, type: 'Pricing', owner: fol, also: fols.length > 1 ? fols.slice(1) : undefined, for: fols.length ? rolesOf(s as any, fols) : [FOL_ROLE[fol] || 'office'], watch: ['owner'], state: 'waiting', waitingOn: 'Client', followUp: fu, tone: 'neutral', where: `Revision ${r.n} · ${fmtMoney(total)} · sent ${NOW}`, action: { label: 'Open estimate', kind: 'estimate:' + e.id } })
    addHist(s, e.jobId, { who: me(), kind: 'pricing', title: `${e.id} revision ${r.n} sent · ${fmtMoney(total)}`, ref: { t: 'estimate', id: e.id } })
  }, o.there ? undefined : `${e0.id} sent · it’s ${namesOf(fols.length ? fols : [fol], null, true)}’s now`, o.there ? { undo: false } : { close: true, sub: `${namesOf(fols.length ? fols : [fol])} ${fols.length > 1 ? 'follow' : 'follows'} up with ${S().jobs[e0.jobId]?.client || 'the client'} ${fu === 'Today' ? 'today' : fu}. It’s on their Today. Yes makes it a project; changes start the next revision.`, flow: [...estSteps(S()).map((x) => ({ who: peopleOn(S(), e0, x.key)[0], label: x.label, state: 'done' as const })), { who: fol, label: 'Follows up', state: 'now' }, { label: 'Client', state: 'next' }] })
  /* QuickBooks connected: the estimate goes there and to the client by email, with QuickBooks' PDF */
  if (qbLive() && !o.there) void pushEstimate(estId, { email: true })
}

/** the client wants changes: a new revision, with each thing they asked for as a note to check off */
export function estRevise(estId: string, what: string, o: { changes?: { text: string; area?: string }[]; asked?: string } = {}) {
  S().commit((s) => {
    const e = s.estimates.find((x) => x.id === estId)
    if (!e) return
    const last = curRev(e)
    e.revs.push({ n: last.n + 1, date: NOW, status: 'draft', what: what || 'Revision', asked: o.asked, lines: last.lines.map((l) => ({ ...l, id: 'el' + ++lid })) })
    ;(o.changes || []).forEach((c, i) => (e.notes ||= []).push({ id: 'nt' + Date.now().toString(36) + i, rev: last.n + 1, by: me(), step: 'review', area: c.area, text: c.text, date: NOW }))
    e.status = 'revision'
    e.backTo = undefined
    e.log.push(L(me(), `Revision ${last.n + 1} started · ${what || 'changes requested'}`))
    const j = s.jobs[e.jobId]
    if (j && PRICING_STAGES.includes(j.stage)) j.stage = 'proposal'
    /* a revision walks the same path: takeoff, office review, owner review */
    giveTo(s, e, 'takeoff')
    addHist(s, e.jobId, { who: me(), kind: 'pricing', title: `Revision ${last.n + 1} requested · ${what || 'changes'}`, ref: { t: 'estimate', id: e.id } })
  }, `Revision started · it’s on ${namesOf(peopleOn(S(), S().estimates.find((x) => x.id === estId)!, 'takeoff'))}’s Today`)
}

export function estLost(estId: string, reason: string) {
  const e0 = S().estimates.find((x) => x.id === estId)
  if (!e0) return
  const j0 = S().jobs[e0.jobId]
  S().commit((s) => {
    const e = s.estimates.find((x) => x.id === estId)!
    e.status = 'lost'
    e.log.push(L(me(), `Marked lost · ${reason}`))
    if (j0) s.lost.unshift({ name: j0.name, client: j0.client, reason, date: NOW })
    closeTasks(s, s.tasks.filter((t) => t.jobId === e.jobId && t.state !== 'done').map((t) => t.id), 'Lost')
  }, `${e0.id} marked lost`)
}

/* an approved estimate builds the project's rooms: every line that tiles a surface becomes that surface; the lines
 * that aren't tile — underlayment, waterproofing, metals, a saddle, a drain — become details of the room's surfaces */
const NOT_TILE: Record<string, (x: { name: string }) => Partial<Record<'prep' | 'edge' | 'notes', string>> | null> = {
  under: (x) => (/floor/i.test(x.name) ? { prep: 'Uncoupling membrane' } : null),
  mud: (x) => (/floor/i.test(x.name) ? { prep: 'Mud bed' } : null),
  selflevel: (x) => (/floor/i.test(x.name) ? { prep: 'Self-level' } : null),
  skim: (x) => (/floor/i.test(x.name) ? null : { prep: 'Skim coat' }),
  wp: (x) => (/shower|tub|wall|niche|bench/i.test(x.name) ? { prep: 'Waterproofing' } : null),
  metals: (x) => (/floor/i.test(x.name) ? null : { edge: 'Metal edges' }),
  saddle: (x) => (/^floor/i.test(x.name) ? { notes: 'Saddle at the door' } : null),
  drain: (x) => (/shower floor/i.test(x.name) ? { notes: 'Linear drain' } : null),
  showerdrain: (x) => (/shower floor/i.test(x.name) ? { notes: 'Shower drain' } : null),
}
/** a surface that isn't tile (waterproofing, metals, a saddle…) — true when it's one of the details above */
export const isDetailKey = (key: string) => !!NOT_TILE[key]
/** put a detail (waterproofing, metals, a saddle, a drain) on the walls and floors of a room it belongs to */
export function detailInto(r: Room, key: string) {
  const f = NOT_TILE[key]
  if (!f) return
  r.surfaces.forEach((x) => {
    const add = f(x)
    if (!add) return
    if (add.prep && !x.prep) x.prep = add.prep
    else if (add.prep && x.prep && !x.prep.toLowerCase().includes(add.prep.toLowerCase())) x.prep = `${x.prep} + ${add.prep.toLowerCase()}`
    if (add.edge && !x.edge) x.edge = add.edge
    if (add.notes && !(x.notes || '').includes(add.notes)) x.notes = x.notes ? `${x.notes} · ${add.notes}` : add.notes
  })
}
const SURF_KEY = (label?: string) => SURFACES.find((x) => x.label.toLowerCase() === (label || '').toLowerCase())?.key
/** (Dec 24, Jacob: "12 Blinky… why isn't the regular floor and walls there? I didn't see it in the scope of work
 *  whatsoever") a line that doesn't say which surface it tiles (an estimate brought in from QuickBooks: "Lg Floor Tile
 *  Install", "Wall Tile Install", "Shower Floor") — its surface from its item's name. Never a floor or a wall dropped */
export function surfaceFromItemName(name?: string): string | undefined {
  const n = (name || '').toLowerCase()
  if (!n) return undefined
  if (/underlay|mud|self.?lev|waterproof|membrane|strata|ditra|skim|metal|saddle|drain|demo|cover|mobiliz|ship|design|fee|deposit|discount|repair|upcharge/.test(n)) return undefined
  if (/shower ?floor|shower pan/.test(n)) return 'Shower floor'
  if (/backsplash|splash/.test(n)) return 'Backsplash'
  if (/\bbase\b/.test(n)) return 'Base'
  if (/ceiling/.test(n)) return 'Ceiling'
  if (/niche/.test(n)) return 'Niche'
  if (/bench/.test(n)) return 'Bench'
  if (/knee ?wall/.test(n)) return 'Knee wall'
  if (/tub apron/.test(n)) return 'Tub apron'
  if (/riser/.test(n)) return 'Risers'
  if (/\bsteps?\b|stair/.test(n)) return 'Steps'
  if (/border/.test(n)) return 'Border'
  if (/window/.test(n)) return 'Window'
  if (/floor/.test(n)) return 'Floor'
  if (/wall|\btub\b/.test(n)) return 'Walls'
  if (/tile/.test(n)) return 'Tile'
  return undefined
}
export function roomsFromEstimate(e: Estimate, items: { id: string; name?: string; surface?: string; type?: string }[]): Room[] {
  const rooms: Room[] = []
  const later: { area: string; key: string }[] = []
  /* each room on the floor it's on in the estimate, with the note next to it on the paper */
  const meta = curRev(e).areas || []
  curRev(e).lines.forEach((l) => {
    const it = items.find((i) => i.id === l.itemId)
    const key = SURF_KEY(l.surface)
    if (key && NOT_TILE[key]) { later.push({ area: l.area, key }); return }
    const named = l.surface && it?.type === 'labor' && it.id !== 'i-wp' && it.id !== 'i-prep' && it.id !== 'i-edge' ? l.surface
      : it?.surface || (it && it.type !== 'material' ? surfaceFromItemName(it.name) : !it ? surfaceFromItemName(l.desc) : undefined)
    /* the same names as a scope built by hand: Floor, Walls, Niche — not "Floor tile", "Tile niche" */
    const surface = named && key && SCOPE_NAME[key] && named === l.surface ? SCOPE_NAME[key] : named
    if (!surface) return
    let r = rooms.find((x) => x.name === l.area)
    if (!r) {
      const m = meta.find((a) => a.name === l.area)
      const floor = floorName(m?.floor)
      rooms.push((r = { name: l.area, pct: 0, surfaces: [], ...(floor ? { floor } : {}), ...(m?.note ? { note: m.note } : {}) }))
    }
    const ex = r.surfaces.find((x) => x.name === surface)
    if (ex) ex.sf = (ex.sf || 0) + l.qty
    else r.surfaces.push({ name: surface, tile: l.tile || '', state: 'notstarted', sf: l.qty, itemId: l.itemId })
  })
  later.forEach(({ area, key }) => { const r = rooms.find((x) => x.name === area); if (r) detailInto(r, key) })
  return rooms
}
/** (Dec 24) a project whose approved estimate had floors and walls its scope never got (lines with no surface label,
 *  brought in from QuickBooks): they're added — once a project, so one taken off on purpose stays off */
function addDroppedSurfaces(s: any) {
  if (!s.rules) return
  const done: string[] = (s.rules.surfacesBack ||= [])
  ;(s.estimates || []).forEach((e: Estimate) => {
    if (e.status !== 'approved' || done.includes(e.jobId) || !s.jobs?.[e.jobId]) return
    done.push(e.jobId)
    const r = e.revs.find((x) => x.status === 'approved') || curRev(e)
    if (!r) return
    const want = roomsFromEstimate({ ...e, revs: [r] }, s.items || [])
    const have: Room[] = (s.rooms[e.jobId] ||= [])
    const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
    want.forEach((w) => {
      const room = have.find((x) => same(x.name, w.name))
      if (!room) { if (have.length === 0) have.push(w); return }
      w.surfaces.forEach((x) => { if (!room.surfaces.some((y) => same(y.name, x.name))) room.surfaces.push(x) })
    })
  })
}
LOAD_HEALS.push(addDroppedSurfaces)

/** called from the award: the estimate is approved and its scope carries over */
export function approveEstimateInAward(s: any, jobId: string, revN?: number) {
  const e: Estimate | undefined = s.estimates.find((x: Estimate) => x.jobId === jobId)
  if (!e) return
  e.status = 'approved'
  e.approvedOn = NOW
  /* the revision picked on the window — else the one sent, else the newest */
  const r = (revN != null ? e.revs.find((x) => x.n === revN) : undefined) || [...e.revs].reverse().find((x) => x.status === 'sent') || curRev(e)
  if (!r) { e.log.push(L(meOf(s.role), 'Approved. It became the project')); return }
  e.revs.forEach((x) => { if (x !== r && x.status === 'sent') x.status = 'superseded' })
  r.status = 'approved'
  e.log.push(L(meOf(s.role), `Approved · revision ${r.n} became the project`))
  if (!s.rooms[jobId]?.length) {
    const rooms = roomsFromEstimate({ ...e, revs: [r] }, s.items)
    if (rooms.length) s.rooms[jobId] = rooms
  }
}

/* ================= the installer PO loop ================= */
const SURF_ITEM: Record<string, string> = { Floor: 'i-floor', Walls: 'i-wall', 'Shower floor': 'i-mosaic', Backsplash: 'i-splash', Border: 'i-border' }
export function surfaceItem(name: string) {
  if (SURF_ITEM[name]) return SURF_ITEM[name]
  if (/shower floor|mosaic/i.test(name)) return 'i-mosaic'
  if (/splash/i.test(name)) return 'i-splash'
  if (/border|coping/i.test(name)) return 'i-border'
  if (/floor|base|landing|steps|field/i.test(name)) return 'i-floor'
  return 'i-wall'
}
/** what we'd pay the installer: square feet from the project's surfaces × the item's installer rate */
/** what an installer gets for a piece of work: his own price (his page → Prices), else the item's standard rate */
export function crewRate(s: { rules: { crewRates?: Record<string, Record<string, number>> }; items: { id: string; cost: number }[] }, /** null: nobody yet, no price */ crew: string | null | undefined, itemId: string): number {
  if (crew === null) return 0
  const his = crew ? s.rules.crewRates?.[crew]?.[itemId] : undefined
  return his != null && his >= 0 ? his : s.items.find((i) => i.id === itemId)?.cost || 0
}
export function draftIPOLines(s: any, jobId: string, crew?: string | null, /** from these of the job's estimates, not all of them */ only?: string[]): IPOLine[] {
  const rooms: Room[] = s.rooms[jobId] || []
  /* the approved estimate in QuickBooks, line by line, at his prices — else the scope's square feet */
  const est = poFromEstimates(s, jobId, (id) => crewRate(s, crew, id), undefined, only)
  if (est) return est.lines
  const items = s.items as { id: string; name: string; cost: number; unit: string }[]
  const byItem: Record<string, number> = {}
  /* each surface pays what its estimate item pays the installer; the sample's surfaces fall back to the standard items */
  rooms.forEach((r) => r.surfaces.forEach((x) => {
    if (!x.sf) return
    const id = x.itemId && items.some((i) => i.id === x.itemId) ? x.itemId : surfaceItem(x.name)
    byItem[id] = (byItem[id] || 0) + x.sf
  }))
  /* (Dec 26, 22:41, Jacob: "It just pulls in master shower install per plans 1370. Like, come on") nothing measured and no
     estimate: nothing to pay for yet. Never a line, or a price, that nobody wrote */
  return Object.entries(byItem).filter(([id]) => items.some((i) => i.id === id)).map(([id, n]) => {
    const it = items.find((i) => i.id === id)!
    const rate = crewRate(s, crew, id)
    return { item: it.name, itemId: id, n, rate, qty: `${n.toLocaleString('en-US')} ${it.unit}`, amount: Math.round(n * (rate || 0)) }
  })
}
/** (Dec 8) the installer picked is the project's crew everywhere — the crew list, the daily updates, Today — and its
 *  days on the calendar from today on (the last installer's) are his. (Picking him used to leave the project's crew as
 *  it was: the crew list kept saying the one before) */
export function syncInstaller(s: Store, jobId: string, crew: PersonKey) {
  const j = s.jobs[jobId]
  if (!j) return
  const was = new Set<string>([j.crew, s.prep[jobId]?.installer].filter((x) => !!x && x !== 'tbd' && x !== crew) as string[])
  j.crew = crew
  j.crewSetOn = TODAY
  if (was.size) s.bookings.forEach((b) => { if (b.jobId === jobId && b.end >= TODAY && b.label !== 'Return visit' && was.has(String(b.crew))) b.crew = crew })
}
/** (Dec 8) a project whose installer was picked before that (his PO, the game plan) but whose crew still says the one
 *  before: put right once, when the office's app opens */
export function fixInstallers() {
  const s0 = S()
  if (!['owner', 'pm', 'office', 'site'].includes(s0.role)) return
  const bad = Object.values(s0.jobs).filter((j) => { const p = s0.prep[j.id]?.installer; return !!p && p !== 'tbd' && !!PEOPLE[p as PersonKey] && !!j.crew && j.crew !== p && !['complete', 'closeout'].includes(j.stage) })
  if (!bad.length) return
  S().commit((s) => {
    bad.forEach((j0) => {
      const j = s.jobs[j0.id]
      const p = s.prep[j0.id]?.installer as PersonKey
      const old = j.crew
      j.crew = p
      j.crewSetOn = TODAY
      s.bookings.forEach((b) => { if (b.jobId === j.id && b.end >= TODAY && b.label !== 'Return visit' && b.crew === old) b.crew = p })
    })
  }, undefined, { undo: false })
}
/** (Dec 8) to-dos made for a login spot nobody has taken ("Back office", "Estimator"…) go to whoever does that part —
 *  someone with that kind of login, else the follow-ups' person, else the admin (steps.realOwner) — so no list says
 *  "Back office" when there's no such person. When the office's app opens, and whenever new to-dos come in */
export async function fixSpots() {
  const { emptySpot, realOwner } = await import('./steps')
  const s0 = S()
  if (!['owner', 'pm', 'office', 'site'].includes(s0.role)) return
  const moves = s0.tasks.filter((t) => t.state !== 'done' && emptySpot(s0, t.owner)).map((t) => ({ id: t.id, to: realOwner(s0, t.owner) })).filter((m) => m.to && !emptySpot(s0, m.to) && !!s0.team.find((x) => x.key === m.to))
  if (!moves.length) return
  S().commit((s) => {
    moves.forEach((m) => {
      const t = s.tasks.find((x) => x.id === m.id)
      if (!t) return
      t.owner = m.to
      const r = s.team.find((x) => x.key === m.to)?.role as Role | undefined
      if (r && !t.for.includes(r)) t.for = [...t.for, r]
    })
  }, undefined, { undo: false })
}
let spotsWatching = false
export function watchSpots() {
  if (spotsWatching) return
  spotsWatching = true
  let t: ReturnType<typeof setTimeout> | null = setTimeout(() => { t = null; void fixSpots() }, 3500)
  useStore.subscribe((st, prev) => { if (st.tasks !== prev.tasks && !t) t = setTimeout(() => { t = null; void fixSpots() }, 1500) })
}
/** the installer penciled in before his PO can be made (no estimate yet — the PO is made from it): he's the one, and
 *  his PO follows the estimate */
export function pencilInstaller(jobId: string, crew: PersonKey) {
  if (!S().jobs[jobId]) return
  S().commit((s) => {
    syncInstaller(s, jobId, crew)
    s.prep[jobId] = { ...(s.prep[jobId] || {}), installer: crew }
    addHist(s, jobId, { who: me(), kind: 'schedule', title: `Installer penciled in · ${PEOPLE[crew].name}`, detail: 'His PO once the estimate is in' })
  }, `${PEOPLE[crew].short} penciled in`, { sub: 'His PO is made once the estimate is in.' })
}
/** the installer is on the job without a PO in the system — a job already going when it came into Tile OS, or one
 *  done on a handshake. His PO steps are done ("no PO"); a PO can still be made any time from Billing. */
export function putOnNoPO(jobId: string, crew: PersonKey) {
  if (!S().jobs[jobId]) return
  S().commit((s) => {
    syncInstaller(s, jobId, crew)
    s.prep[jobId] = { ...(s.prep[jobId] || {}), installer: crew }
    /* a draft with nothing priced on it was only who's on the job — it goes */
    s.ipos = s.ipos.filter((p) => !(p.jobId === jobId && !p.extra && (p.status === 'Rejected' || (p.status === 'Draft' && !p.lines.some((l) => (l.amount || 0) > 0) && !p.changes.length))))
    const recs = (s.stepRecs[jobId] ||= {})
    for (const key of ['installer', 'confirmed']) {
      const r = (recs[key] ||= {})
      r.done = NOW
      r.by = me()
      r.note = `${PEOPLE[crew].name} · no PO`
      delete r.na
    }
    s.tasks.forEach((x) => { if ((x.step === `${jobId}:installer` || x.step === `${jobId}:confirmed`) && x.state !== 'done') { x.state = 'done'; x.doneAt = 'Just now'; x.log.push({ date: NOW, who: me(), text: 'On the job · no PO' }) } })
    addHist(s, jobId, { who: me(), kind: 'schedule', title: `Installer on the job · ${PEOPLE[crew].name}`, detail: 'No PO in Tile OS. One can be made from Billing any time' })
  }, `${PEOPLE[crew].short} is on the job`, { sub: 'No PO. Make one from Billing any time.' })
}
/** the to-do to put more work on his PO: done, it's on one now */
const moreDone = (s: Store, jobId: string) => closeTasks(s, s.tasks.filter((t) => t.state !== 'done' && t.action?.kind === 'pomore:' + jobId).map((t) => t.id), 'On his PO')
/** the job's POs that are out: sent, or accepted */
export const livePOs = (s: Pick<Store, 'ipos'>, jobId: string) => s.ipos.filter((p) => p.jobId === jobId && ['Sent', 'Accepted'].includes(p.status))
/** the same work: its item (or its words) — and the same line: that, in the same room */
const itemKey = (l: IPOLine) => l.itemId || `d:${l.item.toLowerCase().slice(0, 60)}`
/* (Dec 28) the room by its name alone: "MASTER BATHROOM (10x12) 8' ceiling" was "Master bathroom" on a PO made before, and
   "Basement bathroom" was "Bathroom" — the same room */
const roomKeyOf = (room?: string) => (room ? headParts(room).name.toLowerCase().replace(/^(?:basement|attic|outside|exterior)\s+(?=\S)/, '') : '')
export const lineKey = (l: IPOLine) => `${roomKeyOf(l.room)}|${itemKey(l)}`
const unitOf = (l: IPOLine) => l.qty.replace(/^[\d,.\s]+/, '')
/** (Dec 26) what a new PO on the job is for: the estimates picked (none: all of the job) — and when a PO is out for them
 *  already, only what isn't on one yet. A PO for another of its estimates doesn't count */
export function leftLines(s: Store, jobId: string, crew?: string | null, only?: string[]): IPOLine[] {
  const all = draftIPOLines(s, jobId, crew, only)
  const live = livePOs(s, jobId).filter((p) => sameWork(p.ests, only))
  if (!live.length) return all
  /* how much of each line is on one: room by room — and what's on one with no room said, for whichever rooms have it. A line
     with no quantity pays for all of that work */
  const on = { room: new Map<string, number>(), any: new Map<string, number>() }
  live.forEach((p) => {
    /* he's paid on it for the job's other estimates too: what theirs come to isn't this one's */
    const rest = only ? (p.ests || jobEsts(s, jobId).map((e) => e.id)).filter((id) => !only.includes(id)) : []
    const other = rest.length ? poFromEstimates(s, jobId, () => 0, undefined, rest)?.lines || [] : []
    for (const [m, key, mine] of [[on.room, lineKey, (l: IPOLine) => !!l.room], [on.any, itemKey, (l: IPOLine) => !l.room]] as const) {
      const his = new Map<string, number>(), theirs = new Map<string, number>()
      p.lines.filter(mine).forEach((l) => his.set(key(l), l.n ? (his.get(key(l)) || 0) + l.n : Infinity))
      other.forEach((l) => theirs.set(key(l), (theirs.get(key(l)) || 0) + (l.n || 0)))
      his.forEach((n, k) => m.set(k, (m.get(k) || 0) + (n === Infinity ? (theirs.has(k) ? 0 : n) : Math.max(0, n - (theirs.get(k) || 0)))))
    }
  })
  return all.flatMap((l) => {
    let need = l.n || 0
    for (const [m, k] of [[on.room, lineKey(l)], [on.any, itemKey(l)]] as const) {
      const n = m.get(k) || 0
      if (!n) continue
      if (n === Infinity || !l.n) return []
      const use = Math.min(n, need)
      need = Math.round((need - use) * 100) / 100
      m.set(k, n - use)
    }
    return !l.n || need === l.n ? [l] : need > 0 ? [{ ...l, n: need, qty: `${need.toLocaleString('en-US')} ${unitOf(l)}`.trim(), amount: Math.round(need * (l.rate || 0)) }] : []
  })
}
/** more work on a PO he already has: the same work in the same room at the same price is one line */
export function addLines(had: IPOLine[], more: IPOLine[]): IPOLine[] {
  const out = had.map((l) => ({ ...l }))
  more.forEach((l) => {
    const m = out.find((x) => lineKey(x) === lineKey(l) && (x.room || '').toLowerCase() === (l.room || '').toLowerCase() && x.n && l.n && (x.rate || 0) === (l.rate || 0))
    if (!m) { out.push({ ...l }); return }
    m.n = Math.round((m.n! + l.n!) * 100) / 100
    m.qty = `${m.n.toLocaleString('en-US')} ${unitOf(m)}`.trim()
    m.amount += l.amount
  })
  return out
}
/** (Dec 26, 22:41, Jacob: "who decided it goes for Leo? I never said it goes to Leo") he's the project's installer once his PO
 *  goes out — never because a draft has his name on it */
export function putOn(s: Store, p: Pick<IPO, 'jobId' | 'crew' | 'extra'>) {
  if (p.extra) return
  syncInstaller(s, p.jobId, p.crew)
  s.prep[p.jobId] = { ...(s.prep[p.jobId] || {}), installer: p.crew }
}
/** book the installer: his PO (lines from the estimate) is created and sent to him in one step — or saved, not sent yet. It
 *  shows in Purchase orders and on the project; he accepts or turns it down. (Dec 26) A job with a PO out already: the
 *  same installer gets the rest added to his PO (a revision); another one gets his own PO, for his part */
export function bookInstaller(jobId: string, crew: PersonKey, o: { send: boolean; note?: string; /** (Dec 26, 22:20) the estimates it's made from */ ests?: string[]; /** the lines as they were looked over */ lines?: IPOLine[]; /** the draft (or the one he turned down) this takes the place of */ instead?: string; /** (Dec 26) what's done with it next says it */ quiet?: boolean } = { send: true }) {
  const j0 = S().jobs[jobId]
  if (!j0) return ''
  const out = livePOs(S(), jobId)
  const his = out.find((p) => p.crew === crew)
  if (his && o.send) {
    setIPOLines(his.id, addLines(his.lines, o.lines || leftLines(S(), jobId, crew, o.ests)), { revise: true, ests: o.ests })
    S().commit((s) => { s.ipos = s.ipos.filter((p) => p.id !== o.instead || p.status !== 'Draft'); keepWork(s, jobId, o.ests, null) }, undefined, { undo: false })
    return his.id
  }
  /* the drafts (and the ones turned down) it takes the place of: for the same work — never another estimate's */
  const goes = (p: IPO) => p.jobId === jobId && ['Draft', 'Rejected'].includes(p.status) && (p.id === o.instead || (sameWork(p.ests, o.ests) && (!out.length || (!!p.extra && p.crew === crew))))
  /* the job has its PO already: this one is for a part of it, and the job's installer stays who he is — unless this is the
     bigger part (the house, after its fireplace) */
  const main = S().ipos.find((p) => p.jobId === jobId && !p.extra && !goes(p) && p.status !== 'Rejected' && !blankPO(p))
  const worth = (l?: string[]) => (l ? jobEsts(S(), jobId).filter((e) => l.includes(e.id)).reduce((n, e) => n + e.total, 0) : Infinity)
  const extra = !!main && !(main.ests && o.ests && worth(o.ests) > worth(main.ests))
  let id = ''
  S().commit((s) => {
    if (o.send) moreDone(s, jobId)
    if (o.send) putOn(s, { jobId, crew, extra })
    s.ipos = s.ipos.filter((p) => !goes(p) && !(p.jobId === jobId && !extra && blankPO(p)))
    if (main && !extra) { const m = s.ipos.find((p) => p.id === main.id); if (m) m.extra = true }
    keepWork(s, jobId, o.ests, null)
    id = nextPO()
    const lines = o.lines || leftLines(s, jobId, crew, o.ests)
    const total = lines.reduce((n, l) => n + l.amount, 0)
    s.ipos.push({ id, jobId, ...(o.ests?.length ? { ests: o.ests } : {}), crew, status: o.send ? 'Sent' : 'Draft', date: NOW, lines, changes: [], ...(extra ? { extra: true } : {}), log: [L(me(), o.send ? `Sent to ${PEOPLE[crew].name}` : `Saved for ${PEOPLE[crew].name}, not sent yet`), ...(o.note ? [L(me(), o.note)] : [])] })
    if (o.send) newTask(s, { jobId, title: `${PEOPLE[crew].name} to accept ${id} · ${s.jobs[jobId]?.name}`, type: 'Schedule', owner: 'ys', for: ['owner', 'pm'], state: 'waiting', waitingOn: PEOPLE[crew].name, followUp: 'Tomorrow', tone: 'info', where: id, action: { label: 'Open PO', kind: 'ipo:' + id } })
    addHist(s, jobId, { who: me(), kind: 'schedule', title: o.send ? `${id} sent to ${PEOPLE[crew].name} · ${fmtMoney(total)}` : `${id} drafted for ${PEOPLE[crew].name}`, detail: extra ? 'A second installer on the job' : 'Installer PO', ref: { t: 'ipo', id } })
  }, o.quiet ? undefined : o.send ? `PO sent to ${PEOPLE[crew].name}` : `Draft PO saved for ${PEOPLE[crew].name}`, o.send ? { sub: 'His answer shows on the PO.', flow: [{ who: meOf(S().role), label: 'Sent', state: 'done' }, { who: crew, label: 'He accepts', state: 'now' }, { label: 'On the calendar', state: 'next' }] } : undefined)
  /* the real app: his PO goes to him by email */
  if (o.send && id) deliver(id)
  return id
}
/** the real app: his PO goes to him, on WhatsApp and by email, with the link he answers on */
const deliver = (id: string) => {
  if (REAL.cloud) void import('./posend').then((m) => m.deliverIPO(id))
  /* and its copy into QuickBooks */
  void import('./qbpo').then((m) => m.pushIPO(id))
}
export function sendDraftIPO(ipoId: string) {
  const p0 = S().ipos.find((p) => p.id === ipoId)
  if (!p0) return
  S().commit((s) => {
    const p = s.ipos.find((x) => x.id === ipoId)!
    p.status = 'Sent'
    p.date = NOW
    p.log.push(L(me(), `Approved and sent to ${PEOPLE[p.crew].name}`))
    putOn(s, p)
    newTask(s, { jobId: p.jobId, title: `${PEOPLE[p.crew].name} to accept ${p.id} · ${s.jobs[p.jobId]?.name}`, type: 'Schedule', owner: 'ys', for: ['owner', 'pm'], state: 'waiting', waitingOn: PEOPLE[p.crew].name, followUp: 'Tomorrow', tone: 'info', where: p.id, action: { label: 'Open PO', kind: 'ipo:' + p.id } })
    addHist(s, p.jobId, { who: me(), kind: 'schedule', title: `${p.id} sent to ${PEOPLE[p.crew].name} · ${fmtMoney(p.lines.reduce((n, l) => n + l.amount, 0))}`, ref: { t: 'ipo', id: p.id } })
  }, `${p0.id} sent to ${PEOPLE[p0.crew].name}`, { close: true, sub: 'His answer shows on the PO.', flow: [{ who: meOf(S().role), label: 'Sent', state: 'done' }, { who: p0.crew, label: 'He accepts', state: 'now' }, { label: 'On the calendar', state: 'next' }] })
  deliver(ipoId)
}
/** (Dec 26, 22:41, Jacob: "I want to remove it. I can't. Why can't I?") a PO that isn't out, off the list: the one saved for
 *  someone, or the one waiting for its installer. Undo puts it back; the project can always make it again */
export function dropDraft(jobId: string, ests?: string[], ipoId?: string) {
  if (ipoId) return deleteIPO(ipoId)
  const name = S().jobs[jobId]?.name
  if (name) S().commit((s) => { skipPO(s, jobId, ests); keepWork(s, jobId, ests, null) }, 'The PO is off the list', { sub: `You can still make it from ${name}.`, close: true })
}
/** (Dec 8) an installer's PO taken off altogether — from its window's ··· (Undo puts it back). The to-do waiting for his
 *  yes goes with it; the project's What happened says so. Who's on the job stays: he's still the installer, with no PO
 *  (one can be made again from Billing). A draft was never his: with it off, he isn't on the job because of it */
export function deleteIPO(ipoId: string) {
  const p0 = S().ipos.find((p) => p.id === ipoId)
  if (!p0) return
  const at = S().jobs[p0.jobId]?.name
  S().commit((s) => {
    s.ipos = s.ipos.filter((x) => x.id !== ipoId)
    /* not out, or turned down: off the list, and it stays off */
    if (['Draft', 'Rejected'].includes(p0.status)) skipPO(s, p0.jobId, p0.ests)
    if (p0.status === 'Draft') letGo(s, p0.jobId, p0.crew, [])
    s.tasks = s.tasks.filter((t) => t.state === 'done' || !(t.action?.kind === 'ipo:' + ipoId || (t.where === ipoId && t.jobId === p0.jobId)))
    /* kept 30 days under Done → Deleted lately, to be put back */
    toTrash(s, { id: ipoId, kind: 'ipo', title: `${ipoId} · ${PEOPLE[p0.crew]?.name || 'the installer'}`, jobId: p0.jobId, by: me(), data: JSON.parse(JSON.stringify(p0)) })
    if (s.jobs[p0.jobId]) addHist(s, p0.jobId, { who: me(), kind: 'schedule', title: `${ipoId} deleted · ${PEOPLE[p0.crew]?.name || 'the installer'}`, detail: 'The installer’s PO was taken off' })
  }, `${ipoId} deleted`, { close: true, sub: `${PEOPLE[p0.crew]?.name || 'The installer'}’s PO${at ? ` at ${at}` : ''}` })
  if (p0.qb?.id && p0.status !== 'Rejected') void import('./qbpo').then((m) => m.closeIPO(p0))
}
/** change the lines of an installer's PO. A draft simply changes; a PO he already has goes to him again as a new
 *  revision, and he accepts it again. */
export function setIPOLines(ipoId: string, lines: IPOLine[], o: { revise?: boolean; /** another estimate goes on it */ ests?: string[] } = {}) {
  const p0 = S().ipos.find((p) => p.id === ipoId)
  if (!p0) return
  const sum = (ls: IPOLine[]) => ls.reduce((n, l) => n + (l.amount || 0), 0)
  const before = sum(p0.lines)
  const after = sum(lines)
  const rev = (p0.rev || 1) + 1
  S().commit((s) => {
    const p = s.ipos.find((x) => x.id === ipoId)
    if (!p) return
    p.lines = lines
    if (o.ests && p.ests) p.ests = Array.from(new Set([...p.ests, ...o.ests]))
    if (!o.revise) return
    moreDone(s, p.jobId)
    p.rev = rev
    p.status = 'Sent'
    p.date = NOW
    p.log.push(L(me(), `Revision ${rev} sent to ${PEOPLE[p.crew].name} · ${fmtMoney(before)} → ${fmtMoney(after)}`))
    closeTasks(s, s.tasks.filter((t) => t.action?.kind === 'ipo:' + p.id && t.state !== 'done').map((t) => t.id), 'Replaced by the revision')
    newTask(s, { jobId: p.jobId, title: `${PEOPLE[p.crew].name} to accept ${p.id} revision ${rev} · ${s.jobs[p.jobId]?.name}`, type: 'Schedule', owner: 'ys', for: ['owner', 'pm'], state: 'waiting', waitingOn: PEOPLE[p.crew].name, followUp: 'Tomorrow', tone: 'info', where: p.id, action: { label: 'Open PO', kind: 'ipo:' + p.id } })
    addHist(s, p.jobId, { who: me(), kind: 'schedule', title: `${p.id} revised · revision ${rev} sent to ${PEOPLE[p.crew].name}`, detail: `${fmtMoney(before)} → ${fmtMoney(after)}`, ref: { t: 'ipo', id: p.id } })
  }, o.revise ? `Revision ${rev} sent to ${PEOPLE[p0.crew].short}` : undefined, o.revise ? { sub: `${fmtMoney(before)} → ${fmtMoney(after)}. When he OKs it, record it on the PO.` } : undefined)
  if (o.revise) deliver(ipoId)
}
/** a draft, for someone else now, or with its lines changed: the same PO, the same number */
export function changeDraft(ipoId: string, crew: PersonKey, lines: IPOLine[], ests?: string[]) {
  S().commit((s) => {
    const p = s.ipos.find((x) => x.id === ipoId)
    if (!p || p.status !== 'Draft') return
    if (p.crew !== crew) { p.log.push(L(me(), `Saved for ${PEOPLE[crew].name}`)); letGo(s, p.jobId, p.crew, [p.id]); p.crew = crew }
    p.lines = lines
    if (ests?.length) p.ests = ests
  }, undefined, { undo: false })
}
export function answerIPO(ipoId: string, ok: boolean, reason?: string, o: { fromCrew?: boolean } = {}) {
  const p0 = S().ipos.find((p) => p.id === ipoId)
  if (!p0) return
  S().commit((s) => {
    const p = s.ipos.find((x) => x.id === ipoId)!
    p.status = ok ? 'Accepted' : 'Rejected'
    p.reason = ok ? undefined : reason
    p.date = NOW
    p.log.push(L(p.crew, ok ? 'Accepted' : `Rejected${reason ? ' · ' + reason : ''}`))
    /* (a second installer, for a part of the job: the job's installer stays who he was) */
    if (ok) putOn(s, p)
    closeTasks(s, s.tasks.filter((t) => t.action?.kind === 'ipo:' + ipoId || t.action?.kind === 'ipoaccept:' + ipoId).map((t) => t.id), ok ? 'Accepted' : 'Rejected')
    tell(s, `ipo-${ipoId}-${p.rev || 1}-${ok ? 'yes' : 'no'}`, `${PEOPLE[p.crew].short} ${ok ? 'accepted his PO' : 'can’t take the job'} · ${s.jobs[p.jobId]?.name}`, { jobId: p.jobId })
    if (!ok) newTask(s, { jobId: p.jobId, title: `${PEOPLE[p.crew].name} turned down ${s.jobs[p.jobId]?.name}. Pick another installer`, type: 'Schedule', owner: 'ys', for: ['owner', 'pm'], state: 'now', due: 'Today', dueTone: 'warn', tone: 'warn', where: reason || p.id, action: { label: 'Open game plan', kind: 'upcoming' } })
    addHist(s, p.jobId, { who: p.crew, kind: 'schedule', title: `${PEOPLE[p.crew].name} ${ok ? 'accepted' : 'turned down'} ${p.id}`, detail: reason, ref: { t: 'ipo', id: p.id } })
  }, o.fromCrew ? (ok ? `You said yes to ${p0.id}` : `You turned down ${p0.id}`) : ok ? `${PEOPLE[p0.crew].name} accepted ${p0.id}` : `${PEOPLE[p0.crew].name} turned it down`, o.fromCrew ? { close: true, sub: ok ? 'The office books your days once it’s ready. They show here.' : 'The office knows.' } : ok ? { close: true, sub: 'Next: put him on the calendar from the Schedule.', flow: [{ who: meOf(S().role), label: 'Sent', state: 'done' }, { who: p0.crew, label: 'Accepted', state: 'done' }, { label: 'On the calendar', state: 'now' }] } : { close: true, sub: 'Pick another installer. It’s on your Today.' })
  /* turned down: closed in QuickBooks too */
  if (!ok) void import('./qbpo').then((m) => m.pushIPO(ipoId))
}

/* ================= materials, priced from our items ================= */
export function createItemPO(jobId: string, o: { vendor: string; lines: POLine[]; what: string; neededBy: string; replaces?: string }) {
  const id = nextPO()
  const amount = Math.round(o.lines.reduce((n, l) => n + (l.n || 0) * (l.price || 0), 0))
  S().commit((s) => {
    s.pos.unshift({ id, jobId, supplier: o.vendor, what: o.what, lines: o.lines, amount, step: 1, date: NOW, eta: 'Asked for ' + o.neededBy, note: `Sent today · waiting for ${o.vendor} to confirm`, log: [L(me(), `Sent to ${o.vendor}`)] })
    o.lines.forEach((l) => {
      const it = s.items.find((i) => i.id === l.itemId)
      if (it && l.price) it.cost = l.price
    })
    s.mats.forEach((m) => {
      if (m.jobId === jobId && m.status === 'to-order' && o.lines.some((l) => m.name.toLowerCase().includes(l.item.split(' ')[0].toLowerCase()))) {
        m.status = 'sent'
        m.po = id
      }
    })
    newTask(s, { jobId, title: `${id} · waiting for ${o.vendor} to confirm`, type: 'Materials', owner: matBy(s), for: matFor(s), state: 'waiting', waitingOn: o.vendor, followUp: 'Tomorrow', tone: 'warn', where: o.what, action: { label: 'Mark confirmed', kind: 'po:' + id } })
    addHist(s, jobId, { who: me(), kind: 'material', title: `${id} sent to ${o.vendor} · ${fmtMoney(amount)}`, detail: o.lines.map((l) => `${l.qty} ${l.item}`).join(', '), ref: { t: 'po', id } })
  }, `${id} sent to ${o.vendor}`)
  return id
}
/** the estimate's material lines, grouped by the vendor we buy them from */
export function materialsFromEstimate(s: any, jobId: string): { vendor: string; lines: POLine[] }[] {
  const e: Estimate | undefined = s.estimates.find((x: Estimate) => x.jobId === jobId)
  if (!e) return []
  const r = [...e.revs].reverse().find((x) => x.status === 'approved') || curRev(e)
  const groups: Record<string, POLine[]> = {}
  r.lines.forEach((l) => {
    const it = s.items.find((i: any) => i.id === l.itemId)
    if (!it || it.type !== 'material') return
    const v = it.vendor || 'Infinity'
    ;(groups[v] = groups[v] || []).push({ item: it.name, itemId: it.id, n: l.qty, qty: `${l.qty} ${it.unit}${l.qty === 1 ? '' : 's'}`, price: it.cost })
  })
  return Object.entries(groups).map(([vendor, lines]) => ({ vendor, lines }))
}

/* ================= tile selection: what goes where ================= */
export function setSurfaceTile(jobId: string, room: string, surface: string, tag: string) {
  S().commit((s) => {
    const x = s.rooms[jobId]?.find((r) => r.name === room)?.surfaces.find((y) => y.name === surface)
    if (!x) return
    x.tile = tag
    if (x.state === 'unknown' && x.reason === 'Wall tile not confirmed') {
      x.state = 'ready'
      x.reason = undefined
    }
    addHist(s, jobId, { who: me(), kind: 'setup', title: `Tile selection · ${room} ${surface.toLowerCase()} → ${tag ? `${tag} ${s.tiles[jobId]?.[tag]?.name || ''}` : 'not picked'}` })
  }, tag ? `${room} · ${surface} gets ${tag}` : 'Tile cleared')
}

/** how a wall or floor is set — the materials recalculate from it */
export function setSurfaceMethod(jobId: string, room: string, surface: string, method: MethodKey) {
  S().commit((s) => {
    const x = s.rooms[jobId]?.find((r) => r.name === room)?.surfaces.find((y) => y.name === surface)
    if (!x) return
    x.method = method
    addHist(s, jobId, { who: me(), kind: 'setup', title: `${room} · ${surface.toLowerCase()} set on ${METHODS[method].label.toLowerCase()}`, detail: 'Materials recalculated' })
  }, `${room} · ${surface} · ${METHODS[method].label.toLowerCase()} · materials updated`)
}
/** square feet for a wall or floor */
export function setSurfaceSF(jobId: string, room: string, surface: string, sf: number) {
  S().commit((s) => {
    const x = s.rooms[jobId]?.find((r) => r.name === room)?.surfaces.find((y) => y.name === surface)
    if (!x) return
    const was = x.sf
    x.sf = sf || undefined
    /* (Dec 24) typed in: the square feet are this project's own now, not the estimate's */
    delete x.sfSrc
    addHist(s, jobId, { who: me(), kind: 'setup', title: `${room} · ${surface.toLowerCase()} · ${sf} SF`, from: was ? `${was} SF` : undefined, to: `${sf} SF` })
  }, `${room} · ${surface}: ${sf} SF · materials updated`)
}

/* ================= recurring tasks and the daily crew report ================= */
/** the crew list: where each crew is and how many people — for today (that morning), or for the next work day (sent
 *  the night before: the plan, which stands as that day's unless that morning's says otherwise) */
/** (Dec 8, 18:33) why nobody's at a job that's going on — asked on the crew list; the GC hears it from us (the to-do
 *  "Tell the GC" on the Today of the project's manager and its site manager, the words ready to send). "The GC knows
 *  already": nothing to tell */
export const NO_CREW_WHY = [
  { k: 'material', l: 'Waiting for material', say: 'we’re waiting for material' },
  { k: 'gc', l: 'Waiting on the GC', say: 'we’re waiting on a few things on your side' },
  { k: 'site', l: 'Site not ready', say: 'the site isn’t ready for us yet' },
  { k: 'crew', l: 'Crew on another job', say: 'our crew is on another job' },
  { k: 'other', l: 'Something else', say: '' },
  { k: 'knows', l: 'The GC knows already', say: '' },
] as const
/** a project that's going on (its crew is there day to day) — nobody there is news for the GC */
export const goingOn = (j?: { stage: string }) => j?.stage === 'installation'
/** (Dec 15) nobody there, and why — the ones that put a project on hold till the crew's back */
const HOLD_WHY: Record<string, string> = { material: 'Waiting for material', gc: 'Waiting on the GC', site: 'Site not ready' }
/** a hold the crew list put on: why, as the list says it (it opens with it picked) */
export const holdWhyKey = (reason?: string) => Object.keys(HOLD_WHY).find((k) => HOLD_WHY[k] === reason)
/** (Dec 15, Jacob: "we're having guys tomorrow, so automatically this project goes from on hold back to touch-ups or in
 *  progress… instead of having to manually") what the crew list does to each project, by itself — nobody goes through
 *  them by hand: people there, it's back on (off hold); one getting ready starts (In progress); nobody there for the
 *  material, the GC or the site, it's on hold and why (off the daily lists till the crew's back) */
export type CrewMove = { jobId: string; move: 'back' | 'start' | 'hold'; why?: string }
export function crewMoves(s: Pick<Store, 'jobs'>, rows: { jobId: string; workers: number; why?: string }[]): CrewMove[] {
  const out: CrewMove[] = []
  rows.forEach((r) => {
    const j = s.jobs[r.jobId]
    if (!j || PRICING_STAGES.includes(j.stage) || ['closeout', 'complete'].includes(j.stage)) return
    if (r.workers > 0) {
      if (j.hold) out.push({ jobId: j.id, move: 'back', why: j.hold.reason })
      if (['awarded', 'setup', 'verification', 'ready', 'scheduled'].includes(j.stage)) out.push({ jobId: j.id, move: 'start' })
    } else if (r.why && HOLD_WHY[r.why] && !j.hold && ['installation', 'punch'].includes(j.stage)) out.push({ jobId: j.id, move: 'hold', why: HOLD_WHY[r.why] })
  })
  return out
}
/** a copy that's plain data (not the store's draft) */
const plain = <T,>(x: T): T => (x === undefined || x === null ? x : JSON.parse(JSON.stringify(x)))
/** what a move changes, kept — to put it back */
function moveWas(s: Store, j: Job, move: CrewMove['move']): Record<string, any> {
  if (move === 'back') return { hold: plain(j.hold) }
  if (move === 'hold') return {}
  const bk = s.bookings.find((x) => x.jobId === j.id && x.label !== 'Return visit')
  return {
    job: { stage: j.stage, crew: j.crew ?? null, workers: j.workers ?? null, pct: j.pct ?? null, stageDates: plain(j.stageDates) ?? null, keyDate: plain(j.keyDate) ?? null, next: plain(j.next) ?? null },
    prep: plain(s.prep[j.id]) ?? null,
    booking: plain(bk) ?? null,
    ready: plain(s.ready.filter((x) => x.jobId === j.id)),
    closed: s.tasks.filter((t) => t.jobId === j.id && t.type === 'Schedule' && t.state !== 'done').map((t) => ({ id: t.id, state: t.state })),
  }
}
/** a move put back (sent again for the same day without it): the project as it was, its history line gone */
function undoMove(s: Store, m: KeptMove, day: string) {
  const j = s.jobs[m.jobId]
  if (!j) return
  const w = m.was || {}
  if (m.move === 'hold' && j.hold?.crew) delete j.hold
  if (m.move === 'back' && !j.hold && w.hold) j.hold = w.hold
  if (m.move === 'start' && w.job) {
    Object.entries(w.job as Record<string, any>).forEach(([k, v]) => { if (v === null) delete (j as any)[k]; else (j as any)[k] = v })
    if (w.prep) s.prep[j.id] = w.prep; else delete s.prep[j.id]
    if (w.booking) { const i = s.bookings.findIndex((b) => b.id === w.booking.id); if (i >= 0) s.bookings[i] = w.booking }
    else if (w.bookingId) s.bookings = s.bookings.filter((b) => b.id !== w.bookingId)
    ;(w.ready || []).forEach((r: any) => { if (!s.ready.some((x) => x.jobId === r.jobId)) s.ready.push(r) })
    ;(w.closed || []).forEach((c: { id: string; state: any }) => {
      const t = s.tasks.find((x) => x.id === c.id)
      if (!t || t.state !== 'done') return
      t.state = c.state
      delete t.doneAt; delete t.doneOn
      if (t.log?.[t.log.length - 1]?.text === 'Started') t.log.pop()
    })
  }
  s.hist[j.id] = (s.hist[j.id] || []).filter((h) => !(h.ref?.t === 'crewday' && h.ref.day === day && h.ref.move === m.move))
}
const movesWords = (m: CrewMove[]) => {
  const n = (k: CrewMove['move']) => new Set(m.filter((x) => x.move === k).map((x) => x.jobId)).size
  const say = (k: number, one: string, many: string) => (k ? `${k} ${k === 1 ? one : many}` : '')
  return [say(n('back'), 'project back on', 'projects back on'), say(n('start'), 'started', 'started'), say(n('hold'), 'on hold', 'on hold')].filter(Boolean).join(', ')
}
export function sendCrewReport(taskId: string | undefined, rows0: { jobId: string; crew: PersonKey; workers: number; note: string; why?: string }[], day: string = TODAY) {
  const people = rows0.reduce((n, r) => n + r.workers, 0)
  const ahead = day > TODAY
  const when = !ahead ? 'today' : day === addDays(TODAY, 1) ? 'tomorrow' : `on ${dayShort(day)}`
  /* nobody there, and why: said on the list (and in its email) */
  const rows = rows0.map((r) => { const w = r.workers === 0 ? NO_CREW_WHY.find((x) => x.k === r.why) : undefined; return w && !r.note && w.k !== 'other' ? { ...r, note: w.l } : r })
  /* (Dec 15) sent again for the same day: what the list before it moved, and this one doesn't, goes back — the moves
     are worked out on the projects as they'd be then */
  const prior = S().crewDays?.[day]?.moves || []
  const stays = (m: KeptMove) => { const r = rows0.find((x) => x.jobId === m.jobId); return m.move === 'hold' ? !!r && r.workers === 0 && HOLD_WHY[r.why || ''] === m.why : !!r && r.workers > 0 }
  const undo = prior.filter((m) => !stays(m))
  const view: Record<string, Job> = { ...S().jobs }
  undo.forEach((m) => {
    const j = view[m.jobId]
    if (!j) return
    if (m.move === 'start') view[m.jobId] = { ...j, ...Object.fromEntries(Object.entries(m.was?.job || {}).map(([k, v]) => [k, v === null ? undefined : v])) } as Job
    else if (m.move === 'back') view[m.jobId] = { ...j, hold: m.was?.hold }
    else { const { hold: _h, ...x } = j; view[m.jobId] = x as Job }
  })
  /* nobody there at one going on: the GC's told — not again while it's on hold for it (told then) */
  const tell = rows0.filter((r) => r.workers === 0 && r.why !== 'knows' && goingOn(view[r.jobId]) && !view[r.jobId]?.hold)
  const moves = crewMoves({ jobs: view }, rows0)
  S().commit((s) => {
    undo.forEach((m) => undoMove(s, m, day))
    rows.forEach((r) => {
      const b = s.bookings.find((x) => x.jobId === r.jobId && x.crew === r.crew && x.start <= day && x.end >= day) || s.bookings.find((x) => x.jobId === r.jobId && x.crew === r.crew)
      if (b && r.workers > 0) b.workers = r.workers
      /* on the project: who's there that day and how many — the office sees it, and the next one starts from it */
      const j = s.jobs[r.jobId]
      const at = { day, crew: r.crew, workers: r.workers, by: me(), on: TODAY, time: clockNow() }
      if (j) { if (ahead) j.crewPlan = at; else j.onSite = at }
      const who = PEOPLE[r.crew]?.name || 'the crew'
      addHist(s, r.jobId, { who: me(), kind: 'field', title: ahead ? (r.workers ? `Crew for ${dayShort(day)} · ${who}, ${r.workers} ${r.workers === 1 ? 'person' : 'people'}` : `Crew for ${dayShort(day)} · nobody there`) : r.workers ? `Crew report · ${who}, ${r.workers} ${r.workers === 1 ? 'person' : 'people'} on site` : 'Crew report · nobody on site today', detail: r.note || undefined })
    })
    /* (Dec 15) the projects move by themselves: back on, started, on hold — said in each one's history (tap it: that
       day's crew list); kept with the day, to put back if it's sent again without it */
    const when1 = ahead ? dayShort(day) : 'today'
    const kept: KeptMove[] = prior.filter(stays)
    moves.forEach((m) => {
      const j = s.jobs[m.jobId]
      const r = rows.find((x) => x.jobId === m.jobId)
      if (!j || !r) return
      const was = moveWas(s, j, m.move)
      const ref = { t: 'crewday', day, move: m.move }
      if (m.move === 'back') { delete j.hold; addHist(s, j.id, { who: me(), kind: 'schedule', title: `Back on · the crew’s there ${when1}`, detail: `Was on hold: ${m.why}. From the crew list`, ref }) }
      if (m.move === 'start') {
        const had = s.bookings.some((x) => x.jobId === j.id && x.label !== 'Return visit')
        startJob(s, j.id, r.crew, day)
        if (!had) was.bookingId = s.bookings.find((x) => x.jobId === j.id && x.label !== 'Return visit')?.id
        addHist(s, j.id, { who: me(), kind: 'schedule', title: `Started · ${PEOPLE[r.crew]?.name || 'the crew'} ${when1}`, detail: 'In progress, from the crew list', ref })
      }
      if (m.move === 'hold') { j.hold = { reason: m.why!, since: NOW, by: me(), crew: true }; addHist(s, j.id, { who: me(), kind: 'schedule', title: `On hold · ${m.why!.toLowerCase()}`, detail: `Nobody there ${when1}. From the crew list; the crew back, it’s back on`, ref }) }
      kept.push({ ...m, was })
    })
    /* (Dec 15) sent again for the same day: a project taken off this time is off that day's list (it stayed on before,
       and came back in that morning's email) */
    Object.values(s.jobs).forEach((j) => {
      if (rows.some((r) => r.jobId === j.id)) return
      if (ahead && j.crewPlan?.day === day) delete j.crewPlan
      if (!ahead && j.onSite?.day === day) delete j.onSite
    })
    /* (Dec 15) the list as it goes out, kept — each day its own, for good: that morning's email is this, word for word,
       and the Schedule shows it, day by day */
    const lines = rows.map((r) => ({ jobId: r.jobId, crew: r.crew, workers: r.workers, note: r.note || '', ...(r.why ? { why: r.why } : {}) }))
    const snap = crewSnap(s.jobs, s.punch, lines)
    keepCrewDay(s, { day, on: TODAY, time: clockNow(), by: me(), byName: PEOPLE[me()]?.name, rows: lines, ...snap, ...(kept.length ? { moves: kept } : {}) })
    const on = rows.filter((r) => r.workers > 0)
    s.notices.unshift({ id: 'cr' + Date.now(), text: `Crews ${when}, from ${PEOPLE[me()].short}: ${on.map((r) => `${s.jobs[r.jobId]?.name} ${r.workers}`).join(' · ') || 'nobody on site'} · ${people} people`, when: 'Just now', kind: 'field', unread: true, by: me() })
    const t = taskId ? s.tasks.find((x) => x.id === taskId) : s.tasks.find((x) => x.action?.kind === 'crewreport' && x.state === 'now')
    if (t) {
      t.state = 'done'
      t.doneAt = 'Just now'
      t.log.push(L(me(), `Sent · ${rows.length} jobs, ${people} people`))
      if (t.repeat) repeatTask(s, t)
    }
    /* (Dec 8, 18:33) a job going on with nobody there: the GC has to hear it from us, before he finds out — on the Today
       of whoever talks to him, the words to send him ready; whoever tells him taps Told */
    tell.forEach((r) => {
      const j = s.jobs[r.jobId]
      if (!j) return
      const title = `Tell the GC: no crew at ${j.name} ${when}`
      if (s.tasks.some((x) => x.state !== 'done' && x.jobId === j.id && x.title === title)) return
      const gc = j.contacts?.find((c) => /\bgc\b|general contractor|contractor/i.test(c.role || ''))?.name
      const w = NO_CREW_WHY.find((x) => x.k === r.why)
      const words = `${gc ? `Hi ${gc.split(' ')[0]}, a heads-up` : 'A heads-up'}: we won’t have a crew at ${j.name} ${when}${w?.say ? `, ${w.say}` : ''}. We’ll let you know as soon as we’re back.`
      /* the ones who talk to the GC: whoever sent the list, the project's manager and its site manager — on each of their
         Todays, whoever tells him first taps Told */
      const us = Array.from(new Set([me(), realOwner(s, (j.pm || 'ys') as PersonKey), siteOf(s, j)])).filter((k) => !!PEOPLE[k])
      const owner = me()
      newTask(s, { jobId: j.id, title, type: 'Field', owner, also: us.filter((k) => k !== owner), for: rolesOf(s as any, us.length ? us : [owner]), state: 'now', due: 'Today', tone: 'warn', detail: words, log: [L(me(), `Crew list: nobody at ${j.name} ${when}${w && w.k !== 'other' ? ` · ${w.l.toLowerCase()}` : ''}`)] } as any)
    })
  }, `Sent · ${rows.filter((r) => r.workers > 0).length} projects, ${people} people`, { sub: [moves.length ? `${movesWords(moves)[0].toUpperCase()}${movesWords(moves).slice(1)}.` : '', tell.length ? `Next: tell the GC nobody’s at ${tell.length === 1 ? S().jobs[tell[0].jobId]?.name : `${tell.length} projects`} ${when}. It’s on Today, the words ready.` : ahead ? `The office has ${when === 'tomorrow' ? 'tomorrow’s' : `${dayShort(day)}’s`} crews.` : 'The office has it.'].filter(Boolean).join(' ') })
  /* emailed right away to whoever gets it (Settings → Automations → Crew list) — the real app, with email set up */
  const st = S()
  if (mailLive() && !st.rules.crewMail?.off) {
    void emailCrewList(rows, day).then((r) => {
      if (r.ok) showPop({ title: `Sent and emailed · ${people} ${people === 1 ? 'person' : 'people'}`, sub: `To ${r.to.join(', ')}.` })
      else showPop({ title: 'Sent. The email didn’t go out', sub: `${r.why}.`, tone: 'warn' })
    })
  }
}

/** (Dec 15) a day's crew list kept: its own record (the first day's lists, kept in the settings, moved over); the days
 *  gone by keep just their lines */
function keepCrewDay(s: Store, x: import('@/tileos/lib/crewmail').CrewSent) {
  const days = (s.crewDays ||= {})
  const old = s.rules.crewSent
  if (old) { Object.entries(old).forEach(([d, v]) => { if (!days[d]) days[d] = v }); delete s.rules.crewSent }
  days[x.day] = x
  Object.keys(days).forEach((d) => { if (d < TODAY && days[d].punch?.length) days[d] = slimSent(days[d]) })
}
/** (Dec 15, Jacob: "what if I want to modify it?") a day gone by, fixed: who was where, how many — the record only
 *  (nothing is emailed, no project's crew changes) */
export function fixCrewDay(day: string, rows: { jobId: string; crew: string; workers: number; note?: string; why?: string; name?: string }[], sent?: { by?: string; on?: string; time?: string }) {
  S().commit((s) => {
    const was = s.crewDays?.[day] || s.rules.crewSent?.[day]
    const lines = rows.map((r) => ({ jobId: r.jobId, crew: r.crew, workers: r.workers, note: r.note || '', ...(r.why ? { why: r.why } : {}), ...(r.name ? { name: r.name } : {}) }))
    const names = Object.fromEntries(lines.map((r) => [r.jobId, s.jobs[r.jobId]]).filter((e) => !!e[1]).map(([id, j]: any) => [id, { name: j.name, ...(j.address ? { address: j.address } : {}), ...(j.stage ? { stage: j.stage } : {}) }]))
    /* who sent it and when stays (one sent before the lists were kept: as its history says); nothing sent: added */
    const base = was || (sent?.by ? { day, on: sent.on || day, time: sent.time || '', by: sent.by, byName: PEOPLE[sent.by as PersonKey]?.name } : { day, on: TODAY, time: clockNow(), by: me(), byName: PEOPLE[me()]?.name, added: true })
    keepCrewDay(s, { ...base, day, rows: lines, jobs: { ...(was?.jobs || {}), ...names }, punch: was?.punch || [], fixed: { by: me(), on: TODAY, time: clockNow() } })
    lines.forEach((r) => {
      const before = was?.rows.find((x) => x.jobId === r.jobId)
      if (before && before.workers === r.workers && before.crew === r.crew) return
      addHist(s, r.jobId, { who: me(), kind: 'field', title: `Crew for ${dayShort(day)} fixed · ${PEOPLE[r.crew as PersonKey]?.name || 'the crew'}, ${r.workers} ${r.workers === 1 ? 'person' : 'people'}`, ...(before ? { from: `${before.workers}` } : {}) })
    })
  }, `Crews for ${dayShort(day)} fixed`, { sub: 'Only the record. Nothing was emailed.' })
}

export function estFollowUp(estId: string, o: { how: string; outcome: string; next: string }) {
  S().commit((s) => {
    const e = s.estimates.find((x) => x.id === estId)
    if (!e) return
    e.followUp = o.next
    e.log.push(L(me(), `${o.how} · ${o.outcome.toLowerCase()}`))
    const p = s.pricing[e.jobId]
    if (p) {
      p.fu.push({ date: NOW, how: o.how, outcome: o.outcome, by: me() })
      p.nextFollowUp = o.next
    }
    s.tasks.forEach((t) => {
      if (t.jobId === e.jobId && t.state === 'waiting' && t.type === 'Pricing') t.followUp = o.next
    })
    addHist(s, e.jobId, { who: me(), kind: 'pricing', title: `Follow-up on ${e.id} · ${o.how.toLowerCase()} · ${o.outcome.toLowerCase()}`, detail: `Next follow-up ${o.next}`, ref: { t: 'estimate', id: e.id } })
  }, `Logged · next follow-up ${o.next}`)
}
export function estAssign(estId: string, who: PersonKey) {
  S().commit((s) => {
    const e = s.estimates.find((x) => x.id === estId)
    if (!e) return
    e.estimator = who
    e.log.push(L(me(), `Estimator: ${PEOPLE[who].name}`))
    const p = s.pricing[e.jobId]
    if (p) p.estimator = who
  }, `${PEOPLE[who].name} has it`)
}

/* ================= how much of a tile was ordered, put in by hand (or said) ================= */
/** what was ordered of one tile — the store's paperwork number: kept with the tile and on its count, checked against
 *  our takeoff (the walls and floors it goes on, with the extra for cuts). Undo puts it back. */
export function setTileOrdered(jobId: string, tag: string, qty: number, unit: 'SF' | 'boxes' = 'SF') {
  if (!(qty >= 0)) return
  S().commit((s) => orderedIn(s, jobId, tag, qty, unit), `${tag}: ${qty.toLocaleString('en-US')} ${unit === 'boxes' ? (qty === 1 ? 'box' : 'boxes') : 'SF'} ordered`)
}
/** the same, inside a save that's already going (Change by talking makes several changes in one) */
export function orderedIn(s: Store, jobId: string, tag: string, qty: number, unit: 'SF' | 'boxes' = 'SF') {
  const t = s.tiles[jobId]?.[tag]
  if (t) t.paper = { qty, unit }
  const live = (s.rooms[jobId] || []).flatMap((r) => r.surfaces).filter((x) => hasTile(x, tag)).reduce((n, x) => n + sfFor(jobId, x, tag), 0)
  const measured = Math.round(live * 10) / 10
  let c = s.checks.find((x) => x.jobId === jobId && x.tag === tag)
  const box = t?.boxSF
  /* our takeoff in the count's own unit: square feet, or boxes when it's counted in boxes (and a box's SF is known) */
  const inUnit = (u: string) => (/box/i.test(u) ? (box ? Math.round((measured / box) * 10) / 10 : 0) : measured)
  if (!c) {
    const where = (s.rooms[jobId] || []).flatMap((r) => r.surfaces.filter((x) => hasTile(x, tag)).map((x) => `${r.name} ${x.name.toLowerCase()}`)).join(' · ')
    s.checks.push({ jobId, tag, where, unit, measured: inUnit(unit), wastePct: 10, ordered: qty, received: 0, supplier: t?.supplier || '', suppliedBy: t?.suppliedBy || 'GC', eta: 'TBD' })
  } else {
    /* the count follows what's ordered (in its own unit once some came in) — and our takeoff as the walls and floors
       are now */
    let q = qty
    if (c.unit !== unit) {
      if (!c.received) c.unit = unit
      else if (box) q = /box/i.test(c.unit) ? Math.ceil(qty / box) : Math.round(qty * box)
    }
    c.ordered = q
    delete c.accepted
    const m = inUnit(c.unit)
    if (m > 0) c.measured = m
  }
  addHist(s, jobId, { who: meOf(s.role), kind: 'material', title: `${tag} ordered · ${qty.toLocaleString('en-US')} ${unit === 'boxes' ? (qty === 1 ? 'box' : 'boxes') : 'SF'}`, detail: 'Put in by hand' })
}

/* ================= the finish tile the GC orders: log it against our takeoff ================= */
export function logTileOrder(jobId: string, tag: string, o: { sf: number; where: string }) {
  const t = tileOf(jobId, tag)
  const waste = 10
  /* the square feet kept to a tenth, and what's ordered worked out from that same number — so the check after it
     never comes out a square foot short by rounding */
  const measured = Math.round(o.sf * 10) / 10
  const need = Math.ceil(measured * (1 + waste / 100))
  S().commit((s) => {
    if (s.checks.some((c) => c.jobId === jobId && c.tag === tag)) return
    s.checks.push({ jobId, tag, where: o.where, unit: 'SF', measured, wastePct: waste, ordered: need, received: 0, supplier: t?.supplier || 'Best Tile', suppliedBy: t?.suppliedBy || 'GC', eta: 'TBD' })
    addHist(s, jobId, { who: me(), kind: 'material', title: `${tag} ordered by the ${t?.suppliedBy || 'GC'} · ${need} SF`, detail: `Covers the walls and floors: ${Math.round(measured)} SF + ${waste}% for cuts` })
  }, `${tag} logged · ${need} SF, covers the walls and floors`)
}
