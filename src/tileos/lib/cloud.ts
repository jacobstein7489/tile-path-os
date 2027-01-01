/* The company's data in the database (the real app only — the preview page keeps a test in the browser instead).
 *
 * Each project, task, estimate, client… is its own row in `tileos_records`, so two people working at the same time
 * only clash when they change the very same thing (then the later change wins). A change goes up a moment after it's
 * made; everyone else's changes come down live. Days kept as words ("Today", "Tomorrow", "Wed") are turned into the
 * right day when a record written on an earlier day is opened, exactly like a saved test.
 *
 *   map  (jobs, clients, rooms…)    one row per entry, id = the entry's key
 *   list (tasks, POs, estimates…)   one row per item, id = the item's id — plus an "__order" row with the order
 *   one  (rules, access…)           the whole thing in one "__all" row
 */
import type { RealtimeChannel, User } from '@supabase/supabase-js'
import { supabase } from '@/integrations/supabase/client'
import { useStore, DATA_KEYS, freshData, initialData, ensureTiles, ID, signInAs, ME_OF, closeStaleNow, type Data } from '@/tileos/store'
import { oneEach, twinsOf, mergeTwins } from '@/tileos/lib/twins'
import { ownName } from '@/tileos/lib/ownname'
import { oneJobEach } from '@/tileos/features/joinjobs'
import { noTapDrafts } from '@/tileos/features/podraft'
import { REAL, redate, seedCounters, setSaveStatus, appUrl, OFFLINE_WORDS, PUBLISHED } from '@/tileos/lib/save'
import { TODAY } from '@/tileos/lib/today'
import { showPop } from '@/tileos/lib/pop'
import { putLocal, getLocal } from '@/tileos/lib/localdb'
import { ReadError } from '@/tileos/features/reader'
import { askCompanyAI, hearCompanyAI, type Answer, type Heard } from '@/lib/company-ai'
import { setHearer } from '@/tileos/components/ui/voice'
import { streamTalk, TalkStopped } from '@/tileos/lib/talkstream'
import { inviteLink, inviteStatus, sendInvite, removeAccess } from '@/lib/invite'
import { qbBillMails, qbRecent, qbStatus, qbConnect, qbDisconnect, qbItems, qbPushInvoice, qbSendInvoice, qbPayment, qbPull, qbVendorBills, qbEstimates, qbJobs, qbSales, qbMarkEstimate, qbPushPO, qbPushBill, qbDropBill, qbBillsAt, qbOpenEstimate, qbWriteEstimate, qbEstimatePdf } from '@/lib/quickbooks'
import { mailStatus, sendTileMail } from '@/lib/mail'
import { mailBoxes } from '@/lib/mailin'
import { saveMailLogo } from '@/lib/logo'
import { pushKey, pushSave, pushDrop, pushTest } from '@/lib/push'
import { startQbSync, stopQbSync } from '@/tileos/features/qbsync'
import { placesSuggest, placeLocate, placePin, placeLocateMany } from '@/lib/places'
import { njNewHouses } from '@/lib/newhouses'
import { listLinkFor } from '@/lib/list'
import { billLinkFor, pagesLive, poLinkFor, poPageLink } from '@/lib/po'
import { clientLinkFor, clientLookFor } from '@/lib/client'
import { dayLinkFor, visitLinkFor } from '@/lib/visit'
import { chatLinkFor, chatSendFor } from '@/lib/chat'
import { waClaim, waConnect, waHow, waMedia, waSend, waSetup, waForms, waSendForm, waTodo } from '@/lib/whatsapp'
import { filesNoCap } from '@/lib/storage'
import { upFile, type KeepUp } from '@/tileos/lib/upparts'
import { untakenSpot, type Member, type Role } from '@/tileos/data/model'

/* the generated database types don't know this table yet (Lovable regenerates them after the migration) */
const sb = supabase as any
const TABLE = 'tileos_records'
const ORDER = '__order'
const ALL = '__all'
/** this tab — its own changes coming back live are skipped */
const CLIENT = Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4)

/* keys: the company's settings — one row per setting ("k:email", "k:steps"…), so a phone with an older copy that
 * changes one setting can never put the others back the way they were. (They used to go up as one "__all" row: what's
 * in it is still read, under the settings saved one by one since.) */
type Shape = 'map' | 'list' | 'one' | 'keys'
const KEY = 'k:'
const SHAPE: Partial<Record<keyof Data, Shape>> = {
  jobs: 'map', clients: 'map', tiles: 'map', pricing: 'map', hist: 'map', rooms: 'map', diary: 'map', prep: 'map', notes: 'map', pay: 'map',
  messages: 'map', stepRecs: 'map', jobSteps: 'map', seen: 'map', ignored: 'map', crewDays: 'map',
  tasks: 'list', money: 'list', pos: 'list', mats: 'list', checks: 'list', bookings: 'list', notices: 'list', punch: 'list', ipos: 'list', files: 'list', chat: 'list',
  items: 'list', estimates: 'list', designers: 'list', suppliers: 'list', events: 'list', team: 'list', shortages: 'list', trash: 'list',
  ready: 'one', lost: 'one', rules: 'keys', access: 'keys', inactive: 'one', leads: 'list', asks: 'list', bills: 'list', qbStand: 'map', estDrafts: 'map', estLog: 'map',
}
const shapeOf = (k: string): Shape => (SHAPE as any)[k] || 'one'
export function idOf(k: string, el: any): string {
  if (k === 'team') return String(el?.key)
  if (k === 'checks') return `${el?.jobId}|${el?.tag}`
  if (k === 'suppliers') return String(el?.name)
  return el?.id != null ? String(el.id) : JSON.stringify(el).slice(0, 180)
}

export type Row = { collection: string; id: string; data: any; updated_at?: string; client_id?: string | null }
type Change = { up: Row[]; del: { collection: string; id: string }[] }

/* ---------------- what changed between two copies of the data ---------------- */
export function diff(a: Data, b: Data): Change {
  const up: Row[] = []
  const del: { collection: string; id: string }[] = []
  for (const k of DATA_KEYS) {
    const x = (a as any)[k]
    const y = (b as any)[k]
    if (x === y) continue
    const shape = shapeOf(k)
    if (shape === 'one') { up.push({ collection: k, id: ALL, data: y ?? null }); continue }
    if (shape === 'keys') {
      /* only the settings that changed — each its own row (taken out: an empty row) */
      const xo = x || {}, yo = y || {}
      for (const id of Object.keys(yo)) if (xo[id] !== yo[id]) up.push({ collection: k, id: KEY + id, data: yo[id] ?? null })
      for (const id of Object.keys(xo)) if (!(id in yo)) up.push({ collection: k, id: KEY + id, data: null })
      continue
    }
    if (shape === 'map') {
      const xo = x || {}, yo = y || {}
      for (const id of Object.keys(yo)) if (xo[id] !== yo[id]) up.push({ collection: k, id, data: yo[id] })
      for (const id of Object.keys(xo)) if (!(id in yo)) del.push({ collection: k, id })
      continue
    }
    const xm = new Map<string, any>((x || []).map((e: any) => [idOf(k, e), e]))
    const ym = new Map<string, any>((y || []).map((e: any) => [idOf(k, e), e]))
    for (const [id, e] of ym) if (xm.get(id) !== e) up.push({ collection: k, id, data: e })
    for (const id of xm.keys()) if (!ym.has(id)) del.push({ collection: k, id })
    /* (a chat goes by its times: no list of the order to send along with every message) */
    if (k !== 'chat' && [...xm.keys()].join('\n') !== [...ym.keys()].join('\n')) up.push({ collection: k, id: ORDER, data: [...ym.keys()] })
  }
  return { up, del }
}

/* ---------------- rows → data, and rows laid onto data ---------------- */
const empty = (k: string) => (shapeOf(k) === 'map' ? {} : shapeOf(k) === 'list' ? [] : undefined)
/** the data as the database has it; keys with no rows at all are empty (or, with `base`, the clean start's) */
export function assemble(rows: Row[], base?: Data): Data {
  const by = new Map<string, Row[]>()
  rows.forEach((r) => { const l = by.get(r.collection); if (l) l.push(r); else by.set(r.collection, [r]) })
  const d: any = {}
  for (const k of DATA_KEYS) {
    const rs = by.get(k)
    if (!rs?.length) { d[k] = base ? (base as any)[k] : empty(k); continue }
    const shape = shapeOf(k)
    if (shape === 'one') d[k] = rs.find((r) => r.id === ALL)?.data ?? (base ? (base as any)[k] : undefined)
    else if (shape === 'keys') {
      /* the old whole copy (or the clean start's), then each setting saved on its own on top */
      const all = rs.find((r) => r.id === ALL)?.data
      const o: any = { ...((all && typeof all === 'object' ? all : base ? (base as any)[k] : null) || {}) }
      rs.forEach((r) => { if (!r.id.startsWith(KEY)) return; const id = r.id.slice(KEY.length); if (r.data == null) delete o[id]; else o[id] = r.data })
      d[k] = o
    }
    else if (shape === 'map') d[k] = Object.fromEntries(rs.map((r) => [r.id, r.data]))
    else {
      const order: string[] = rs.find((r) => r.id === ORDER)?.data || []
      const els = new Map(rs.filter((r) => r.id !== ORDER).map((r) => [r.id, r.data]))
      d[k] = [...order.filter((id) => els.has(id)).map((id) => els.get(id)), ...[...els.keys()].filter((id) => !order.includes(id)).map((id) => els.get(id))]
    }
  }
  return d as Data
}
/** lay changed rows (and deletions) onto a copy of the data — everything not touched keeps its identity */
export function patch(data: Data, rows: Row[], dels: { collection: string; id: string }[]): Data {
  const d: any = { ...data }
  const touched = new Set<string>()
  const own = (k: string) => {
    if (touched.has(k)) return
    touched.add(k)
    const shape = shapeOf(k)
    d[k] = shape === 'map' || shape === 'keys' ? { ...(d[k] || {}) } : shape === 'list' ? [...(d[k] || [])] : d[k]
  }
  for (const r of rows) {
    if (!(DATA_KEYS as string[]).includes(r.collection)) continue
    const k = r.collection
    const shape = shapeOf(k)
    if (shape === 'one') { if (r.id === ALL) d[k] = r.data; continue }
    /* a setting: just that one. (An app that hasn't updated yet still sends the whole thing — the settings saved one
       by one are newer, so it's left for the next full load, which reads it under them.) */
    if (shape === 'keys') {
      if (!r.id.startsWith(KEY)) continue
      own(k)
      const id = r.id.slice(KEY.length)
      if (r.data == null) delete d[k][id]
      else d[k][id] = r.data
      continue
    }
    own(k)
    if (shape === 'map') { d[k][r.id] = r.data; continue }
    const list: any[] = d[k]
    if (r.id === ORDER) {
      const order: string[] = r.data || []
      const els = new Map(list.map((e) => [idOf(k, e), e]))
      d[k] = [...order.filter((id) => els.has(id)).map((id) => els.get(id)), ...list.filter((e) => !order.includes(idOf(k, e)))]
      continue
    }
    const i = list.findIndex((e) => idOf(k, e) === r.id)
    if (i >= 0) list[i] = r.data
    else list.push(r.data)
  }
  for (const x of dels) {
    if (!(DATA_KEYS as string[]).includes(x.collection)) continue
    const k = x.collection
    const shape = shapeOf(k)
    if (shape === 'one' || shape === 'keys') continue
    own(k)
    if (shape === 'map') delete d[k][x.id]
    else d[k] = (d[k] as any[]).filter((e) => idOf(k, e) !== x.id)
  }
  return d as Data
}

/* ---------------- a record written on an earlier day: "Tomorrow" becomes the right day ---------------- */
const dayOf = (ts?: string) => {
  if (!ts) return TODAY
  const t = new Date(ts)
  if (isNaN(t.getTime())) return TODAY
  const p = (n: number) => String(n).padStart(2, '0')
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}`
}
const fresh = (r: Row): Row => {
  const day = dayOf(r.updated_at)
  return day === TODAY || r.id === ORDER ? r : { ...r, data: redate(r.data, day) }
}

/* ---------------- the database calls ---------------- */
export type CloudProblem = 'setup' | 'network' | 'denied'
const kindOf = (e: any): CloudProblem => {
  const msg = `${e?.code || ''} ${e?.message || ''}`.toLowerCase()
  if (/42p01|pgrst205|could not find the table|does not exist|schema cache/.test(msg)) return 'setup'
  if (/42501|permission|rls|not allowed|jwt/.test(msg)) return 'denied'
  return 'network'
}
async function loadAll(): Promise<Row[]> {
  const out: Row[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from(TABLE).select('collection,id,data,updated_at').order('collection').order('id').range(from, from + 999)
    if (error) throw error
    out.push(...(data || []))
    if (!data || data.length < 1000) break
  }
  return out
}
const recentDeletes = new Set<string>()
async function push(c: Change) {
  for (let i = 0; i < c.up.length; i += 200) {
    const part = c.up.slice(i, i + 200).map((r) => ({ collection: r.collection, id: r.id, data: r.data ?? null, client_id: CLIENT }))
    const { error } = await sb.from(TABLE).upsert(part, { onConflict: 'collection,id' })
    if (error) throw error
  }
  const by = new Map<string, string[]>()
  c.del.forEach((x) => { const l = by.get(x.collection); if (l) l.push(x.id); else by.set(x.collection, [x.id]) })
  for (const [col, ids] of by) {
    ids.forEach((id) => recentDeletes.add(col + '\u0000' + id))
    for (let i = 0; i < ids.length; i += 200) {
      const { error } = await sb.from(TABLE).delete().eq('collection', col).in('id', ids.slice(i, i + 200))
      if (error) throw error
    }
  }
}

/* ---------------- keeping the store and the database in step ---------------- */
let synced: Data | null = null
let timer: ReturnType<typeof setTimeout> | null = null
let sending = false
let again = false
let channel: RealtimeChannel | null = null
let unsub: (() => void) | null = null
const pickNow = (): Data => { const s: any = useStore.getState(); const d: any = {}; DATA_KEYS.forEach((k) => (d[k] = s[k])); return d }
function schedule(ms = 400) {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => { timer = null; void flush() }, ms)
}
export async function flush() {
  if (!synced) return
  /* opened from the device's copy, the newest still coming down: what's done waits for it, then goes up on top */
  if (sending || catching) { again = true; return }
  const now = pickNow()
  const c = diff(synced, now)
  if (!c.up.length && !c.del.length) return
  if (c.up.some((r) => r.collection === 'jobs' && SAMPLE.jobs.has(r.id))) {
    /* the sample got onto the screen somehow — it never goes up; open fresh from the database */
    setSaveStatus({ saving: false, problem: 'Reloading your data…' })
    location.reload()
    return
  }
  sending = true
  setSaveStatus({ saving: true })
  try {
    await push(c)
    /* only what was sent counts as saved — anything changed while it was going up goes next */
    synced = patch(synced, c.up, c.del)
    const was = offline
    offline = false
    setSaveStatus({ saving: false, at: Date.now(), problem: undefined })
    keepCopy(0)
    if (was) showPop({ title: 'Back online. Everything went up', sub: 'What you did without signal is saved for everyone now.' })
  } catch (e) {
    const k = kindOf(e)
    if (k === 'network') offline = true
    setSaveStatus({ saving: false, problem: k === 'denied' ? 'Your login can’t save changes. Ask the admin' : OFFLINE_WORDS })
    if (k !== 'denied') schedule(5000)
  } finally {
    sending = false
    if (again) { again = false; schedule(50) }
  }
}
/* other people's changes, a few at a time */
let inbox: { up: Row[]; del: { collection: string; id: string }[] } = { up: [], del: [] }
let inboxTimer: ReturnType<typeof setTimeout> | null = null
function receive(p: any) {
  const row: Row | undefined = p.new && Object.keys(p.new).length ? p.new : undefined
  if (p.eventType === 'DELETE') {
    const old = p.old || {}
    const key = old.collection + '\u0000' + old.id
    if (recentDeletes.has(key)) { recentDeletes.delete(key); return }
    if (old.collection && old.id) inbox.del.push({ collection: old.collection, id: old.id })
  } else if (row) {
    if (row.client_id === CLIENT) return
    inbox.up.push(fresh(row))
  }
  if (!inboxTimer) inboxTimer = setTimeout(applyInbox, 120)
}
function applyInbox() {
  inboxTimer = null
  const { up, del } = inbox
  inbox = { up: [], del: [] }
  if (!synced || (!up.length && !del.length)) return
  /* lay it on both copies, so it isn't sent back up; anything we changed meanwhile still goes */
  synced = patch(synced, up, del)
  const next = onePlace(patch(pickNow(), up, del), false)
  ensureTiles(next as any)
  useStore.setState(next as any)
  keepCopy()
  closeStaleNow()
}

/* ---------------- no signal: a copy on this device ---------------- */
/* Everything is kept on the device as it changes. With no signal the app opens from that copy and keeps working; what's
 * done meanwhile waits on the device and goes up by itself when the signal is back — after the newest from the
 * database comes down, so nobody's work is lost (when two people changed the very same thing, the later one wins). */
type Copy = { at: number; data: Data; synced: Data }
let uid = ''
let offline = false
let copyTimer: ReturnType<typeof setTimeout> | null = null
let reconnecting: Promise<boolean> | null = null
let lastLook = 0
const DAY = 24 * 60 * 60 * 1000
/** nothing waiting to be saved — going up, or onto this device */
export const allSaved = () => !timer && !sending && !copyTimer
/** right before the app reloads itself (a newer version, lib/device): what's waiting goes up now and the copy on this
 *  device is written now, so nothing done in the last second is lost (what can't go up yet goes from the copy after) */
export async function settle(): Promise<void> {
  const within = (p: Promise<unknown>, ms: number) => Promise.race([p.catch(() => undefined), new Promise((r) => setTimeout(r, ms))])
  if (timer) { clearTimeout(timer); timer = null }
  await within(flush(), 3000)
  if (copyTimer) { clearTimeout(copyTimer); copyTimer = null }
  if (uid && synced) await within(putLocal('copy:' + uid, { at: Date.now(), data: pickNow(), synced } satisfies Copy), 1500)
}
function keepCopy(ms = 1200) {
  if (!uid || !synced) return
  if (copyTimer) clearTimeout(copyTimer)
  copyTimer = setTimeout(() => {
    copyTimer = null
    if (!uid || !synced) return
    void putLocal('copy:' + uid, { at: Date.now(), data: pickNow(), synced } satisfies Copy).catch(() => { /* no room on the device — it still saves online */ })
  }, ms)
}
/** each person in one place on the team (lib/twins): two places for one person become one, and the site manager's
 *  untaken built-in place folds into the company's own site manager (`all`: on a full load — a live change only
 *  checks for two places). Whoever is signed in moves along with it. */
/** (Dec 22, Jacob: "who keeps on creating these users… Materials, Estimator, Back office… I didn't create them… why
 *  these users keep on popping back") the built-in login spots from the very first start that nobody ever took aren't
 *  people: off the team on every load (and so out of the database on the next save). Their open to-dos go to whoever
 *  does that work (features/flows2 fixSpots → steps.realOwner) */
function noSpots(d: Data): Data | null {
  if (!(d.team || []).some(untakenSpot)) return null
  return { ...d, team: d.team.filter((m) => !untakenSpot(m)) }
}
function onePlace(d: Data, all = true): Data {
  let data: Data | null = null
  let to = new Map<string, string>()
  { const ns = noSpots(d); if (ns) { data = ns; d = ns } }
  /* (Dec 9) the admin's name: Yanky Stein, whatever older copy says otherwise (lib/ownname) — on a full load and on
     every change that comes in */
  { const named = ownName(d); if (named) { data = named; d = named } }
  /* (Dec 26) the POs that one tap on a name used to make */
  if (all) { const fixed = noTapDrafts(d); if (fixed) { data = fixed; d = fixed } }
  /* the same job twice from Asana (its estimate and the job): one project */
  if (all) { try { const one = oneJobEach(d, (REAL.me as any) || 'ys'); if (one) { data = one; d = one } } catch { /* never in the way of the data coming in */ } }
  if (all) { const r = oneEach(d); if (r) { data = r.data; to = r.to } }
  else { const tw = twinsOf(d.team); if (tw.length) { data = mergeTwins(d, tw); tw.forEach((t) => t.drop.forEach((k) => to.set(k, t.keep))) } }
  if (!data) return d
  const me = REAL.me
  if (me && to.has(me)) {
    const k = to.get(me)! as any
    REAL.me = k
    ME_OF[useStore.getState().role] = k
  }
  return data
}
/** is the app working from the device's copy right now (no signal) */
export const isOffline = () => offline
/** the newest from the database, with what this device did meanwhile laid on top — then that goes up */
export function reconnect(): Promise<boolean> {
  if (!synced) return Promise.resolve(false)
  return (reconnecting ||= (async () => {
    try {
      /* a sign-in that ran out while there was no signal is renewed first */
      await supabase.auth.getSession().catch(() => null)
      const rows = (await loadAll()).map(fresh)
      if (!synced) return false
      const now = pickNow()
      const mine = diff(synced, now)
      const db = assemble(rows, now)
      const merged = onePlace(patch(db, mine.up, mine.del))
      ensureTiles(merged as any)
      synced = db
      useStore.setState(merged as any)
      closeStaleNow()
      lastLook = Date.now()
      if (offline) setSaveStatus({ problem: undefined })
      if (!channel) channel = sb.channel('tileos-records').on('postgres_changes', { event: '*', schema: 'public', table: TABLE }, receive).subscribe()
      if (mine.up.length || mine.del.length) schedule(30)
      else if (offline) offline = false
      keepCopy()
      return true
    } catch (e) {
      if (kindOf(e) === 'network') { offline = true; setSaveStatus({ saving: false, problem: OFFLINE_WORDS }) }
      return false
    } finally { reconnecting = null }
  })())
}
/* ---------------- opened from the device's copy: the newest comes down right after ---------------- */
/* Opened before on this device, the app opens straight from its copy — no waiting on the database — and the newest
 * comes down a moment later with anything done meanwhile laid on top (as when the signal comes back). Until it's down,
 * what's done waits on the device. No answer for a while (a basement with one bar): it carries on from the copy and
 * tries again, as with no signal. */
let catching = false
let catchTurn = 0
let catchP: Promise<void> | null = null
const CATCH_WAIT = 20_000
/** a start that waits for the database (the first time on a device, or after a problem) — the next open, once */
const FULL = 'tileos-full-load'
function catchUp() {
  const turn = ++catchTurn
  catching = true
  const giveUp = setTimeout(() => {
    if (turn !== catchTurn || !catching) return
    catchTurn++
    catching = false
    offline = true
    setSaveStatus({ saving: false, problem: OFFLINE_WORDS })
    if (again) { again = false; schedule(50) }
  }, CATCH_WAIT)
  catchP = (async () => {
    try {
      /* a sign-in that ran out is renewed first */
      await supabase.auth.getSession().catch(() => null)
      const rows = (await loadAll()).map(fresh)
      if (turn !== catchTurn || !synced) return
      const now = pickNow()
      /* what this device did since its copy was last in step — never sent, or done just now */
      const mine = diff(synced, now)
      const db = assemble(rows, undefined)
      let data = assemble(rows, freshData(initialData()))
      const cleaned = withoutSample(data)
      if (cleaned) data = cleaned.data
      if (mine.up.length || mine.del.length) data = patch(data, mine.up, mine.del)
      data = onePlace(data)
      ensureTiles(data as any)
      seedCounters(JSON.stringify(data))
      synced = db
      offline = false
      useStore.setState(data as any)
      closeStaleNow()
      lastLook = Date.now()
      setSaveStatus({ saving: false, problem: undefined })
      if (cleaned) showPop({ title: `Took the sample out of your data`, sub: `${cleaned.jobs} sample project${cleaned.jobs === 1 ? '' : 's'} (115 Park, 118 Park…) and everything tied to them. Your own work wasn’t touched.` })
      if (!channel) channel = sb.channel('tileos-records').on('postgres_changes', { event: '*', schema: 'public', table: TABLE }, receive).subscribe()
      void startQbSync()
      catching = false
      again = false
      /* whatever the clean start filled in, and what was done meanwhile, goes up */
      schedule(30)
      keepCopy(0)
    } catch (e) {
      if (turn !== catchTurn) return
      const k = kindOf(e)
      catching = false
      if (k === 'network') {
        offline = true
        setSaveStatus({ saving: false, problem: OFFLINE_WORDS })
        if (again) { again = false; schedule(50) }
        return
      }
      /* not let in, or the database isn't set up: open again the way that waits for it — it says what's wrong */
      try { sessionStorage.setItem(FULL, '1') } catch { /* private window */ }
      location.reload()
    } finally {
      clearTimeout(giveUp)
    }
  })()
}

/** pull down to refresh: send what's waiting, then bring the newest down */
export async function refreshNow(): Promise<'ok' | 'offline' | 'none'> {
  if (!synced) return 'none'
  /* just opened, the newest already on its way: that is the refresh */
  if (catching && catchP) { await Promise.race([catchP, new Promise((r) => setTimeout(r, CATCH_WAIT))]); return offline || catching ? 'offline' : 'ok' }
  await flush().catch(() => null)
  return (await reconnect()) ? 'ok' : 'offline'
}
const onOnline = () => { if (!catching) void reconnect() }
/* (Dec 29, 13:07, Jacob: "I exited and it didn't save") he goes to another app, or locks the phone: what he did in the last second is on
   the phone now, not a second from now (it can let go of the app right then), and it starts going up */
const onLeave = () => {
  if (timer) { clearTimeout(timer); timer = null; void flush() }
  if (copyTimer) { clearTimeout(copyTimer); copyTimer = null; if (uid && synced) void putLocal('copy:' + uid, { at: Date.now(), data: pickNow(), synced } satisfies Copy).catch(() => undefined) }
}
const onLook = () => { if (document.visibilityState === 'hidden') { onLeave(); return } if (!catching && document.visibilityState === 'visible' && Date.now() - lastLook > 60_000) void reconnect() }
let retry: ReturnType<typeof setInterval> | null = null
let tidyTimer: ReturnType<typeof setInterval> | null = null

/* ---------------- the sample never lives in the company's data ---------------- */
/* The preview's sample projects (115 Park, 118 Park…) have fixed ids no real record can have — real ones are made
 * from the time they were created. If any ever reached the database, they're taken out on the next start, with
 * everything tied to them; and nothing with a sample project's id is ever sent up. */
const SAMPLE = (() => {
  const d = initialData()
  return { d, jobs: new Set(Object.keys(d.jobs)), clients: new Set(Object.keys(d.clients)), tasks: new Set(d.tasks.map((t) => t.id)) }
})()
const KEEP = new Set(['team', 'items', 'suppliers', 'rules', 'access'])
export function withoutSample(d: Data): { data: Data; jobs: number } | null {
  const found = Object.keys(d.jobs || {}).filter((id) => SAMPLE.jobs.has(id))
  if (!found.length) return null
  const out: any = { ...d }
  const sampleJob = (j: unknown) => typeof j === 'string' && SAMPLE.jobs.has(j)
  for (const k of DATA_KEYS) {
    if (KEEP.has(k)) continue
    const v: any = (d as any)[k]
    if (!v) continue
    if (k === 'jobs' || k === 'clients') {
      const ids = k === 'jobs' ? SAMPLE.jobs : SAMPLE.clients
      out[k] = Object.fromEntries(Object.entries(v).filter(([id]) => !ids.has(id)))
    } else if (k === 'inactive') {
      out[k] = (v as string[]).filter((x) => !SAMPLE.clients.has(x.replace(/^client:/, '')))
    } else if (k === 'lost') {
      const sl = new Set(SAMPLE.d.lost.map((x) => x.name + '|' + x.client))
      out[k] = (v as any[]).filter((x) => !sl.has(x.name + '|' + x.client))
    } else if (k === 'pay') {
      out[k] = v
    } else if (shapeOf(k) === 'map') {
      out[k] = Object.fromEntries(Object.entries(v).filter(([id]) => !SAMPLE.jobs.has(id)))
    } else if (Array.isArray(v)) {
      const own = new Set(((SAMPLE.d as any)[k] || []).map((e: any) => idOf(k, e)))
      out[k] = v.filter((e: any) => !(sampleJob(e?.jobId) || (k === 'tasks' && SAMPLE.tasks.has(e?.id)) || (!e?.jobId && own.has(idOf(k, e)) && k !== 'tasks')))
    }
  }
  return { data: out as Data, jobs: found.length }
}

/* ---------------- a new version of the app arrives (Lovable's editor swaps code in place) ---------------- */
/* Swapping the code in place would start the app over without the company's data — the screen would show an empty
 * or made-up copy that saves nowhere. So the page reloads instead, and opens from the database as always. */
if (import.meta.hot) import.meta.hot.on('vite:beforeUpdate', () => { if (synced) location.reload() })

/* ---------------- starting: load, sign the person in, then keep in step ---------------- */
export type StartResult = { ok: true; member: Member; /** the data came from this device's copy, or the database */ from?: 'device' | 'database' } | { ok: false; why: CloudProblem; detail?: string }
/** is there a copy of this person's data on this device (to open with no signal) */
let copyRead: { uid: string; p: Promise<Copy | undefined> } | null = null
const readCopy = (userId: string) => {
  if (copyRead?.uid !== userId) copyRead = { uid: userId, p: getLocal<Copy>('copy:' + userId).catch(() => undefined) }
  return copyRead.p
}
export async function hasCopy(userId: string) { try { return !!(await readCopy(userId))?.data } catch { return false } }
/** a copy good to open from: in step with the database not two weeks ago */
const usable = (c?: Copy): c is Copy => !!(c?.data && c.synced && Date.now() - c.at < 14 * DAY)
/** the collections a newer version of the app added, which an older copy doesn't have yet */
function withGaps(d: Data): Data {
  const missing = DATA_KEYS.filter((k) => (d as any)[k] === undefined)
  if (!missing.length) return d
  const base: any = freshData(initialData())
  const out: any = { ...d }
  for (const k of missing) out[k] = base[k]
  return out as Data
}
export async function startCloud(user: User, opts: { admin: boolean; name: string; appRoles: string[] }): Promise<StartResult> {
  uid = user.id
  const copy = await readCopy(user.id)
  copyRead = null
  /* opened here before: straight from the copy, the newest right after (see catchUp) */
  let full = false
  try { full = sessionStorage.getItem(FULL) === '1'; sessionStorage.removeItem(FULL) } catch { /* private window */ }
  const quick = !full && usable(copy)
  let rows: Row[] | null = null
  if (!quick) try { rows = await loadAll() } catch (e: any) {
    const k = kindOf(e)
    /* no signal: open from this device's copy — it all goes up when the signal is back */
    if (k !== 'network' || !copy?.data || !copy.synced) return { ok: false, why: k, detail: e?.message }
  }
  let cleaned: ReturnType<typeof withoutSample> = null
  if (rows) {
    const base = freshData(initialData())
    /* the database as it is (what's "saved"), and the data to work with (with the clean start filling any gaps) */
    const fixed = rows.map(fresh)
    const db = assemble(fixed, undefined)
    let data = assemble(fixed, base)
    cleaned = withoutSample(data)
    if (cleaned) data = cleaned.data
    /* done on this device with no signal and never sent (the app was closed before the signal came back): it goes up now */
    if (copy?.data && copy.synced && Date.now() - copy.at < 14 * DAY) {
      const mine = diff(copy.synced, copy.data)
      if (mine.up.length || mine.del.length) data = patch(data, mine.up, mine.del)
    }
    data = onePlace(data)
    ensureTiles(data as any)
    seedCounters(JSON.stringify(data))
    ID.sfx = '.' + CLIENT.slice(0, 4)
    synced = db
    offline = false
    useStore.getState().replaceData(data)
  } else {
    const data = onePlace(withGaps(copy!.data))
    ensureTiles(data as any)
    seedCounters(JSON.stringify(data))
    ID.sfx = '.' + CLIENT.slice(0, 4)
    synced = copy!.synced
    /* the copy because there's no signal — or because it's quicker, the newest on its way */
    offline = !quick
    useStore.getState().replaceData(data)
  }
  REAL.cloud = true
  REAL.admin = opts.admin
  REAL.email = user.email || undefined
  /* the admin lets people in from Settings → Team */
  REAL.people = opts.admin ? { waiting: waitingPeople, letIn } : undefined
  /* the admin invites people by email: the server makes the account with the login type and sends the invite email
     ("You're invited") — never a password reset. Someone taken off the team before starts fresh and gets a real
     invite again. The link always opens the published app (from the Lovable editor, the page's own address is its
     private preview). */
  REAL.invite = opts.admin ? async (p) => {
    const email = p.email.trim().toLowerCase()
    const say = (m: string) => (/60 seconds|rate limit|too many|security purposes/i.test(m) ? 'One a minute per address. Wait a moment and send it again' : m)
    /* from the address Settings → Email has for "Everything else" — else from the admin sending it */
    const from = useStore.getState().rules.email?.other || REAL.email
    const r = await sendInvite({ data: { email, name: p.name, role: APP_ROLE[p.role], redirectTo: appUrl(), from: from ? `Cobblestone Tile <${from}>` : undefined } })
    if (!r.ok) throw new Error(say(r.why))
    if (r.already) return { what: 'already' as const }
    return { what: r.resent ? 'resent' as const : 'sent' as const, at: r.sentAt || new Date().toISOString() }
  } : undefined
  /* when the email doesn't land: a one-time link the admin texts them — it signs them in and asks for a password */
  REAL.inviteLink = opts.admin ? async (p) => { const r = await inviteLink({ data: { email: p.email, name: p.name, role: APP_ROLE[p.role], redirectTo: appUrl() } }); if (!r.ok) throw new Error(r.why); return r.link } : undefined
  /* the Team page: when each invite went out and whether they've signed in */
  REAL.inviteStatus = opts.admin ? async (emails) => { const r = await inviteStatus({ data: { emails } }); if (!r.ok) throw new Error(r.why); return r.users } : undefined
  /* someone taken off the team: the server takes their login away, so signing in doesn't put them back on */
  REAL.removeAccess = opts.admin ? async (p) => { const r = await removeAccess({ data: p }); if (!r.ok) throw new Error(r.why) } : undefined
  /* does an email from the app reach anyone? the admin sends one to himself — a password link he can ignore */
  REAL.testEmail = opts.admin && user.email ? async () => { const { error } = await supabase.auth.resetPasswordForEmail(user.email!, { redirectTo: appUrl() }); if (error) throw new Error(error.message); return user.email! } : undefined
  /* the company's AI reads paperwork; files go to the company's storage */
  REAL.ai = askAI
  REAL.talk = talkAI
  setHearer(hearAI)
  REAL.files = files
  /* QuickBooks: invoices and payments go there, payments made there come back. Email: POs to suppliers, invoices */
  REAL.places = { suggest: (q, near) => placesSuggest({ data: { q, near: near || null } }), locate: (q, near) => placeLocate({ data: { q, near: near || null } }), pin: (url) => placePin({ data: { url } }), locateMany: (list, near, box) => placeLocateMany({ data: { list, near: near || null, box: box || null } }) }
  REAL.newHouses = (towns, since) => njNewHouses({ data: { towns, since } })
  /* (Dec 8) an installer's touch-ups page: the published app's address, so it opens on his phone */
  REAL.poLink = async (id, crew) => { try { const r = await poLinkFor({ data: { id, crew } }); return r.ok ? `${PUBLISHED}/p/${r.token}` : null } catch { return null } }
  REAL.poPage = async (id, crew) => { try { const r = await poPageLink({ data: { id, crew } }); return r.ok ? `${PUBLISHED}/p/${r.token}` : null } catch { return null } }
  REAL.clientLink = async (w) => { try { const r = await clientLinkFor({ data: w }); return r.ok ? `${PUBLISHED}/p/${r.token}` : null } catch { return null } }
  REAL.clientLook = async (w) => { try { const r = await clientLookFor({ data: w }); return r.ok ? r.html : null } catch { return null } }
  REAL.billLink = async (crew) => { try { const r = await billLinkFor({ data: { crew } }); return r.ok ? `${PUBLISHED}/p/${r.token}` : null } catch { return null } }
  let pagesThere = typeof location !== 'undefined' && location.origin === PUBLISHED
  REAL.pagesLive = async () => { if (pagesThere) return true; try { pagesThere = (await pagesLive()).live; return pagesThere } catch { return true } }
  REAL.listLink = async (who, list) => { try { const r = await listLinkFor({ data: { who, list } }); return r.ok ? `${PUBLISHED}/l/${r.token}` : null } catch { return null } }
  /* (Dec 22) WhatsApp in: a message's media fetched and kept (a voice note comes back to be written down); the webhook
     address for Settings */
  REAL.waMedia = async (a) => (await waMedia({ data: a })) as any
  REAL.waHear = (audio, type) => hearAI(audio, '', undefined, { type })
  REAL.waSetup = async () => (await waSetup({ data: { base: PUBLISHED } })) as any
  REAL.waConnect = async () => (await waConnect({ data: { base: PUBLISHED } })) as any
  REAL.waClaim = async (notice) => !!(await waClaim({ data: { notice } }))?.ok
  REAL.waTodo = async () => (await waTodo()) || null
  REAL.waSend = async (to, text) => (await waSend({ data: { to, text } })) as any
  REAL.waForms = async (submit) => (await waForms({ data: { submit: !!submit } })) as any
  REAL.waSendForm = async (to, form, params, then, page) => (await waSendForm({ data: { to, form, params, then, page } })) as any
  REAL.waHow = async (ids) => { try { return (await waHow({ data: { ids } })) as any } catch { return {} } }
  REAL.chatSend = (d) => chatSendFor({ data: d })
  REAL.chatLink = async (jobId, id) => { const r = await chatLinkFor({ data: { jobId, id } }); return r.token ? `${PUBLISHED}/v/${r.token}` : null }
  REAL.saveNow = () => { if (timer) { clearTimeout(timer); timer = null } void flush() }
  REAL.dayLink = async (day, jobs, from, look) => { try { const r = await dayLinkFor({ data: { day, jobs, from, ...(look ? { look } : {}) } }); return r.ok ? `${PUBLISHED}/v/${r.token}` : null } catch { return null } }
  REAL.visitLink = async (jobId, day, snap) => { try { const r = await visitLinkFor({ data: { jobId, day, snap } }); return r.ok ? { ok: true as const, url: `${PUBLISHED}/v/${r.token}` } : { ok: false as const, why: r.why === 'denied' ? 'Only the team can send it' : r.why === 'nokey' ? 'The visit page isn’t set up on the server yet' : 'Couldn’t keep the visit just now · try again' } } catch { return { ok: false as const, why: 'Couldn’t reach the server' } } }
  REAL.qb = { status: () => qbStatus(), connect: (o) => qbConnect({ data: o || {} }), disconnect: () => qbDisconnect(), items: () => qbItems(), mails: (d) => qbBillMails({ data: d }), recent: (since) => qbRecent({ data: { since } }), push: (d) => qbPushInvoice({ data: d }), send: (d) => qbSendInvoice({ data: d }), pay: (d) => qbPayment({ data: d }), pull: (ids) => qbPull({ data: { ids } }), bills: (since) => qbVendorBills({ data: { since } }), estimates: (since) => qbEstimates({ data: { since } }), po: (d) => qbPushPO({ data: d }), bill: (d) => qbPushBill({ data: d }), dropBill: (d) => qbDropBill({ data: d }), billsAt: (ids) => qbBillsAt({ data: { ids } }), markEstimate: (id, lost, got, from) => qbMarkEstimate({ data: { id, lost, got, from } }), openEstimate: (id) => qbOpenEstimate({ data: { id } }), writeEstimate: (d) => qbWriteEstimate({ data: d }), estimatePdf: (id) => qbEstimatePdf({ data: { id } }), jobs: () => qbJobs(), sales: (since) => qbSales({ data: { since } }) }
  REAL.mail = { status: () => mailStatus(), send: (m) => sendTileMail({ data: m }) }
  REAL.mailLogo = (png) => saveMailLogo({ data: { data: png } })
  REAL.mailBoxes = async (read) => { try { return await mailBoxes({ data: { read: !!read } }) } catch { return { ok: false as const, why: 'Couldn’t reach the server' } } }
  /* notifications: this device on or off, and a test */
  REAL.push = { key: () => pushKey(), save: (d) => pushSave({ data: d }), drop: (endpoint) => pushDrop({ data: { endpoint } }), test: () => pushTest() }
  REAL.refresh = refreshNow
  setSaveStatus({ where: 'cloud', mode: 'fresh', saving: false, problem: offline ? OFFLINE_WORDS : undefined })
  const member = linkMember(user, opts)
  if (!offline && !quick) void startQbSync()
  if (cleaned) showPop({ title: `Took the sample out of your data`, sub: `${cleaned.jobs} sample project${cleaned.jobs === 1 ? '' : 's'} (115 Park, 118 Park…) and everything tied to them. Your own work wasn’t touched.` })
  /* whatever the clean start filled in (the first time: everything) goes up right away */
  if (!offline && !quick) schedule(30)
  if (!quick) keepCopy(0)
  lastLook = Date.now()
  unsub?.()
  unsub = useStore.subscribe((s, prev) => { if (DATA_KEYS.some((k) => (s as any)[k] !== (prev as any)[k])) { schedule(); keepCopy() } })
  channel?.unsubscribe()
  channel = offline ? null : sb.channel('tileos-records').on('postgres_changes', { event: '*', schema: 'public', table: TABLE }, receive).subscribe()
  window.addEventListener('beforeunload', () => { if (timer) { clearTimeout(timer); void flush() } })
  /* the signal comes back, or the phone wakes up: the newest comes down, and what was done meanwhile goes up */
  window.addEventListener('online', onOnline)
  document.addEventListener('visibilitychange', onLook)
  if (retry) clearInterval(retry)
  retry = setInterval(() => { if (offline && !catching) void reconnect() }, 30_000)
  /* (Dec 21) what's over closes and goes up: now, and every 10 minutes (a day ends while the app is open) */
  closeStaleNow()
  if (tidyTimer) clearInterval(tidyTimer)
  tidyTimer = setInterval(closeStaleNow, 10 * 60_000)
  if (quick) catchUp()
  return { ok: true, member, from: rows ? 'database' : 'device' }
}
/* the tests (in development only) can hand in a change as if someone else made it */
if (import.meta.env.DEV && typeof window !== 'undefined') (window as any).__tileosCloud = { receive, flush, applyNow: () => applyInbox(), client: CLIENT }
export function stopCloud() {
  catchTurn++
  catching = false
  stopQbSync()
  unsub?.(); unsub = null
  channel?.unsubscribe(); channel = null
  synced = null
  uid = ''
  REAL.refresh = undefined
  window.removeEventListener('online', onOnline)
  document.removeEventListener('visibilitychange', onLook)
  if (retry) { clearInterval(retry); retry = null }
  if (tidyTimer) { clearInterval(tidyTimer); tidyTimer = null }
}

/* ---------------- the admin's sample projects: try everything, nothing saved ---------------- */
/* A made-up company — every kind of project and estimate, at every point — to click through and test. The company's
 * own data isn't loaded, nothing here goes up to the database, no emails or invites go out, and no files are kept.
 * "Back to my projects" (the bar on top) opens the company's own data again. */
export function startSample(user: User, opts: { admin: boolean; name: string; appRoles: string[] }): StartResult {
  stopCloud()
  const data = initialData()
  ensureTiles(data as any)
  seedCounters(JSON.stringify(data))
  ID.sfx = '.' + CLIENT.slice(0, 4)
  useStore.getState().replaceData(data)
  REAL.cloud = false
  REAL.sampleView = true
  REAL.admin = opts.admin
  REAL.email = user.email || undefined
  REAL.people = undefined
  REAL.invite = undefined
  REAL.inviteLink = undefined
  REAL.inviteStatus = undefined
  REAL.removeAccess = undefined
  REAL.testEmail = undefined
  REAL.files = undefined
  REAL.qb = undefined
  REAL.places = undefined
  REAL.listLink = undefined
  REAL.poLink = undefined
  REAL.poPage = undefined
  REAL.billLink = undefined
  REAL.clientLink = undefined
  REAL.clientLook = undefined
  REAL.pagesLive = undefined
  REAL.visitLink = undefined
  REAL.dayLink = undefined
  REAL.saveNow = undefined
  REAL.waSend = REAL.waSendForm = REAL.waForms = REAL.waHow = undefined
  REAL.chatSend = undefined
  REAL.chatLink = undefined
  REAL.mail = undefined
  REAL.mailLogo = undefined
  REAL.mailBoxes = undefined
  REAL.push = undefined
  stopQbSync()
  REAL.ai = askAI
  REAL.talk = talkAI
  setHearer(hearAI)
  setSaveStatus({ where: 'none', mode: 'sample', saving: false, problem: undefined })
  const member = linkMember(user, opts)
  return { ok: true, member }
}

/* ---------------- the company's AI and file storage ---------------- */
const AI_WORDS: Record<string, string> = {
  nokey: 'AI isn’t switched on for the app yet. In Lovable, ask: “Turn on Lovable AI for this project.”',
  busy: 'The AI is busy right now. Try again in a minute.',
  credits: 'The AI credits are used up. Add credits in Lovable (Settings → Plans & credits).',
  denied: 'Only the team can use this. Ask the admin to let you in.',
  error: 'Couldn’t read it just now · try again.',
}
const asDataUrl = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(b) })
/* a recording (16 kHz WAV, base64), written down by the company's AI — when the browser can't listen */
async function hearAI(audio: string, hint: string, signal?: AbortSignal, opts?: { type?: string; live?: boolean; walk?: boolean }): Promise<string> {
  let r: Heard
  try { r = (await hearCompanyAI({ data: { audio, hint, type: opts?.type, live: opts?.live, walk: opts?.walk } })) as Heard } catch (e: any) {
    console.warn('AI hearing failed', e)
    throw new ReadError('error', /unauthorized/i.test(String(e?.message)) ? 'Sign in again, then try once more.' : AI_WORDS.error)
  }
  if (signal?.aborted) throw new ReadError('cancelled', 'Stopped.')
  if (r.ok) return r.text
  if (r.detail) console.warn('AI hearing said no:', r.why, r.detail)
  throw new ReadError(r.why, r.why === 'error' && r.detail ? `the AI couldn’t (${r.detail.slice(0, 140)})` : AI_WORDS[r.why] || AI_WORDS.error)
}
async function askAI(prompt: string, pages: Blob[], signal?: AbortSignal, opts?: { fast?: boolean; walk?: boolean }): Promise<string> {
  const urls = await Promise.all(pages.slice(0, 10).map(asDataUrl))
  if (signal?.aborted) throw new ReadError('cancelled', 'Stopped.')
  let r: Answer
  try { r = (await askCompanyAI({ data: { prompt, pages: urls, fast: opts?.fast, walk: opts?.walk } })) as Answer } catch (e: any) {
    console.warn('AI call failed', e)
    throw new ReadError('error', /unauthorized/i.test(String(e?.message)) ? 'Sign in again, then try once more.' : AI_WORDS.error)
  }
  if (signal?.aborted) throw new ReadError('cancelled', 'Stopped.')
  if (r.ok) return r.text
  if (r.detail) console.warn('AI said no:', r.why, r.detail)
  throw new ReadError(r.why, AI_WORDS[r.why] || AI_WORDS.error)
}
/* the assistant talking: its answer as it's written, so the words show while it writes (lib/talkstream) — the usual
   way, all at once, when that doesn't work */
async function talkAI(prompt: string, onText: (soFar: string) => void, signal?: AbortSignal): Promise<string> {
  let token = ''
  try { token = (await supabase.auth.getSession()).data.session?.access_token || '' } catch { /* the usual way */ }
  if (token) {
    try {
      const all = await streamTalk(token, prompt, onText, signal)
      if (all) return all
    } catch (e) {
      if (e instanceof TalkStopped) throw new ReadError('cancelled', 'Stopped.')
    }
  }
  return askAI(prompt, [], signal, { fast: true })
}
const BUCKET = 'tileos-files'
/* (Dec 13, Jacob: "How come I can't upload videos") a big file goes up in parts (lib/upparts): how far it is, and on
   from where it got to when the signal drops. Too big for the bucket: its limit comes off once (from the server) */
const NET = {
  url: String(import.meta.env['VITE_SUPABASE_URL'] || ''),
  key: String(import.meta.env['VITE_SUPABASE_PUBLISHABLE_KEY'] || '') || undefined,
  token: async () => ((await sb.auth.getSession()).data?.session?.access_token as string | undefined),
}
let noCap: Promise<boolean> | null = null
const takeCapOff = () => (noCap ||= filesNoCap().then((r) => !!r?.ok).catch(() => { noCap = null; return false }))
const files = {
  async put(jobId: string, id: string, file: Blob, name: string, onPct?: (pct: number) => void, keep?: KeepUp) {
    const path = `${jobId}/${id}-${name.replace(/[^\w.\-]+/g, '_').slice(-80)}`
    await upFile({
      net: NET, bucket: BUCKET, path, file, onPct, keep, capOff: takeCapOff,
      plain: async () => {
        const { error } = await sb.storage.from(BUCKET).upload(path, file, { contentType: file.type || undefined, upsert: false })
        return error ? { status: Number(error.statusCode || error.status) || undefined, message: error.message } : null
      },
    })
    return path
  },
  async url(path: string) {
    const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(path, 60 * 10)
    if (error || !data?.signedUrl) throw error || new Error('no link')
    return data.signedUrl as string
  },
  async remove(path: string) {
    const { error } = await sb.storage.from(BUCKET).remove([path])
    if (error) throw error
  },
}

/* ---------------- who's signed in: their place on the team ---------------- */
const ROLE_OF: Record<string, Role> = { admin: 'owner', gm: 'owner', pm: 'pm', sales: 'sales', estimator: 'estimator', site_manager: 'site', office_coordinator: 'office', accounting: 'accounting', installer: 'crew', viewer: 'office' }
export const APP_ROLE: Record<Role, string> = { owner: 'admin', pm: 'pm', office: 'office_coordinator', takeoff: 'estimator', estimator: 'estimator', sales: 'sales', site: 'site_manager', materials: 'office_coordinator', accounting: 'accounting', crew: 'installer', client: 'viewer' }
function linkMember(user: User, opts: { admin: boolean; name: string; appRoles: string[] }): Member {
  const s = useStore.getState()
  const email = (user.email || '').toLowerCase()
  const role = ROLE_OF[opts.appRoles[0]] || 'office'
  let m = s.team.find((x) => x.uid === user.id) || (email ? s.team.find((x) => (x.email || '').toLowerCase() === email) : undefined)
  /* the first admin to sign in is the owner on the team list */
  if (!m && opts.admin) m = s.team.find((x) => x.role === 'owner' && !x.uid)
  /* not on the list yet: the empty place for their job (the site manager's, the back office's) — the same one Let in
     gives them, so signing in before the admin's Let in has reached this phone doesn't make a second place for them */
  const spot = !m && !opts.admin ? s.team.find((x) => !x.uid && !x.email && x.role === role && x.status !== 'off') : undefined
  if (spot) {
    const [first, ...rest] = (opts.name || email.split('@')[0] || '').split(' ').filter(Boolean)
    const key = spot.key
    s.commit((x) => { const t = x.team.find((y) => y.key === key); if (t) { if (!t.last && first) { t.first = first; t.last = rest.join(' ') || undefined } t.uid = user.id; t.email = user.email || undefined; t.status = 'active' } })
    m = useStore.getState().team.find((x) => x.key === key)
  } else if (!m) {
    const [first, ...rest] = (opts.name || email.split('@')[0] || 'New person').split(' ')
    const key = ('u' + user.id.replace(/-/g, '').slice(0, 8)) as any
    m = { key, first, last: rest.join(' ') || undefined, email: user.email || undefined, role, status: 'active', uid: user.id }
    const mm = m
    s.commit((x) => { x.team.push(mm) })
  } else if (m.uid !== user.id || (!m.email && user.email)) {
    const key = m.key
    s.commit((x) => { const t = x.team.find((y) => y.key === key); if (t) { t.uid = user.id; if (!t.email && user.email) t.email = user.email } })
  }
  const me = useStore.getState().team.find((x) => x.key === m!.key)!
  REAL.home = me.role
  REAL.me = me.key
  signInAs(me.key)
  return me
}

/* ---------------- the admin lets people in ---------------- */
export type Waiting = { uid: string; name: string; email: string; since: string }
/** people who signed up and aren't let in yet */
export async function waitingPeople(): Promise<Waiting[]> {
  const [{ data: profiles, error: e1 }, { data: roles, error: e2 }] = await Promise.all([
    sb.from('profiles').select('user_id,full_name,email,created_at,is_active').order('created_at', { ascending: false }),
    sb.from('user_roles').select('user_id'),
  ])
  if (e1 || e2) throw e1 || e2
  const has = new Set((roles || []).map((r: any) => r.user_id))
  return (profiles || []).filter((p: any) => !has.has(p.user_id) && p.is_active !== false).map((p: any) => ({ uid: p.user_id, name: p.full_name || p.email || 'New person', email: p.email || '', since: p.created_at }))
}
/** let someone in as a team member with a role (a new team member, or one already on the list) */
export async function letIn(p: Waiting, role: Role, memberKey?: string) {
  const { error } = await sb.from('user_roles').insert({ user_id: p.uid, role: APP_ROLE[role] })
  if (error && !/duplicate/i.test(error.message || '')) throw error
  const s = useStore.getState()
  s.commit((x) => {
    /* the place they already have (their sign-in, their email) — or the one the admin picked for them */
    const mail = p.email.trim().toLowerCase()
    const t = x.team.find((y) => y.uid === p.uid) || (mail ? x.team.find((y) => (y.email || '').trim().toLowerCase() === mail) : undefined) || (memberKey ? x.team.find((y) => y.key === memberKey) : undefined)
    if (t) {
      /* an empty spot on the team (no email yet) takes their name */
      if (!t.email && p.name) { const [first, ...rest] = p.name.split(' '); t.first = first; t.last = rest.join(' ') || undefined }
      t.uid = p.uid; t.email = t.email || p.email; t.role = role; t.status = 'active'
    }
    else {
      const [first, ...rest] = (p.name || p.email.split('@')[0]).split(' ')
      x.team.push({ key: ('u' + p.uid.replace(/-/g, '').slice(0, 8)) as any, first, last: rest.join(' ') || undefined, email: p.email || undefined, role, status: 'active', uid: p.uid })
    }
  }, `${p.name} can sign in now`)
}
