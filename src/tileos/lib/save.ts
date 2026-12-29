/* Keeping a test. Everything done in the mockup is saved: in this browser (so it opens instantly) and, when the page
 * runs on claude.ai, in the person's own private space there — the same test on the phone and the computer.
 * Dates saved as "Today", "Tomorrow" or "Wed" are turned back into real days when the test opens on a later day.
 * Tests that pin a day (?today=…) or ask for the sample (?sample) open the sample and don't save, unless the address
 * also says ?save. */
import * as React from 'react'
import { useStore, DATA_KEYS, initialData, freshData, pickData, seedTasks, signInAs, meOf, type Data } from '@/tileos/store'
import { seedLines } from '@/tileos/features/flows2'
import { seedRefs } from '@/tileos/lib/utils'
import { TODAY, addDays, dow, pickedLabel } from '@/tileos/lib/today'
import { showPop } from '@/tileos/lib/pop'
import type { Role, PersonKey } from '@/tileos/data/model'
import type { QbStatus, InvoiceIn, InvoiceOut, QbPaid, QbBilled, QbEst, QbCust, QbInv, QbSales } from '@/lib/quickbooks'
import type { MailStatus, MailIn } from '@/lib/mail'

export type SaveMode = 'sample' | 'fresh'
type Meta = { v: number; day: string; at: number; mode: SaveMode; keys: Record<string, { gen: number; n: number }> }
type Saved = { meta: Meta; json: Record<string, string> }
const V = 1
const CHUNK = 60000
const LS = 'tileos-test-v1'
const OFF = (() => {
  try { const p = new URLSearchParams(location.search); return (p.has('today') || p.has('sample')) && !p.has('save') } catch { return false }
})()

/* ---------------- what the screens show ---------------- */
export type SaveStatus = { where: 'account' | 'browser' | 'cloud' | 'none'; at?: number; mode: SaveMode; saving: boolean; problem?: string }
/** someone who signed up in the real app and is waiting for the admin to let them in */
export type WaitingPerson = { uid: string; name: string; email: string; since: string }
/** set by the real app (not the mockup): it saves to the company's database, who signed in, how to sign out —
 *  and, for the admin, the people waiting to be let in */
/** the published app — where every emailed link goes. From the Lovable editor the page runs on a private preview
 *  address that needs a Lovable login, so links never point there. */
export const PUBLISHED = 'https://cobblestone.lovable.app'
export function appUrl(): string {
  if (typeof location === 'undefined') return PUBLISHED
  const h = location.hostname
  if (/preview--|lovableproject\.com$|\.lovable\.dev$|^localhost$|^127\.|^0\.0\.0\.0$/.test(h) || location.protocol === 'file:') return PUBLISHED
  return location.origin
}
export const REAL: {
  cloud: boolean; admin: boolean; home: Role; email?: string; signOut?: () => void
  /** who's signed in (the real app) — "Back to me" comes back to this person */
  me?: PersonKey
  /** the real app, looking at the sample projects for a walk around — nothing is saved, one tap goes back */
  sampleView?: boolean
  people?: { waiting: () => Promise<WaitingPerson[]>; letIn: (p: WaitingPerson, role: Role, memberKey?: string) => Promise<void> }
  /** the real app sends the invite email itself (the admin only): 'sent', or 'already' when they'd signed up before */
  invite?: (p: { email: string; name: string; role: Role }) => Promise<{ what: 'sent' | 'resent' | 'already'; at?: string }>
  /** a one-time link to text them instead (the real app, the admin only): it signs them in and asks for a password */
  inviteLink?: (p: { email: string; name: string; role: Role }) => Promise<string>
  /** where each invite stands, by email (lower-case): when it went out, when they last signed in — the admin only */
  inviteStatus?: (emails: string[]) => Promise<Record<string, { invited?: string; signedIn?: string; confirmed?: string; made?: string }>>
  /** the admin sends himself an email from the app, to see that emails land at all — resolves with the address */
  testEmail?: () => Promise<string>
  /** someone taken off the team (the real app, the admin only): their login stops working — the server takes it away */
  removeAccess?: (p: { email?: string; uid?: string }) => Promise<void>
  /** the company's AI on the server: read these pages (pictures) and answer the prompt */
  ai?: (prompt: string, pages: Blob[], signal?: AbortSignal, opts?: { /** the assistant talking: a quick answer */ fast?: boolean }) => Promise<string>
  /** the assistant talking: the quick answer, sent on as it's written — onText gets all of it so far, each time more comes */
  talk?: (prompt: string, onText: (soFar: string) => void, signal?: AbortSignal) => Promise<string>
  /** the company's file storage: keep a file with a project, and a link to open it */
  files?: { put: (jobId: string, id: string, file: Blob, name: string, /** (Dec 13) how far it is, 0–100 */ onPct?: (pct: number) => void) => Promise<string>; url: (path: string) => Promise<string>; remove: (path: string) => Promise<void> }
  /** (Dec 8) the link to an installer's touch-ups page, with their photos and videos (no sign-in: the link is the key) */
  /** (Dec 8) his list's page: the link, and the list as it's sent (the page shows it) */
  /** (Dec 25) the link to an installer's own PO page, where he answers */
  poLink?: (id: string, crew: string) => Promise<string | null>
  /** (Dec 26) the page a PO is looked over on before it goes, or (with a crew) the one he says if he can do a job on */
  poPage?: (id: string, crew?: string) => Promise<string | null>
  /** (Dec 28) the published site has the pages these links open (it's behind until it's published): false, and a link would
   *  open a 404 */
  pagesLive?: () => Promise<boolean>
  listLink?: (who: string, list?: import('@/lib/listtypes').SentList) => Promise<string | null>
  /** (Dec 9) a site visit's page: its link (the visit as it's sent is kept for it) — or why there's none */
  visitLink?: (jobId: string, day: string, snap: import('@/lib/visittypes').VisitSnap) => Promise<{ ok: true; url: string } | { ok: false; why: string }>
  /** (Dec 22) WhatsApp in: a message's photo, video or voice note fetched and kept; a voice note in words; the webhook address */
  waMedia?: (a: { notice: string; n: number }) => Promise<{ ok: true; file: import('@/lib/wajob').WaFile; audio?: string } | { ok: false; why: string }>
  waHear?: (audio: string, type: string) => Promise<string>
  /** (Dec 23) a new WhatsApp message taken by this screen — false: another one has it */
  waClaim?: (notice: string) => Promise<boolean>
  /** (Dec 23) a WhatsApp message from the office's number — window: it's been more than a day since they wrote */
  waSend?: (to: string, text: string) => Promise<{ ok: true; id: string } | { ok: false; why: string; window?: boolean }>
  waSetup?: () => Promise<{ ok: true; url: string; key: boolean; signed: boolean } | { ok: false; why: string }>
  /** (Dec 23) the Telnyx side done by Tile OS: the profile with its address, every WhatsApp number linked to it */
  waConnect?: () => Promise<{ ok: true; numbers: { phone: string; name?: string; state: string; linked: boolean }[]; profile: string } | { ok: false; why: string }>
  /** (Dec 24) the approved messages at Meta: how each stands; submit: sent to Meta (the admin) */
  waForms?: (submit?: boolean) => Promise<{ ok: true; forms: import('@/lib/waforms').WaFormState[] } | { ok: false; why: string }>
  /** (Dec 24) an approved message from the office's number; then: the answer that goes once they reply */
  waSendForm?: (to: string, form: string, params: string[], then?: { id: string; text: string; name?: string; by?: string }, /** (Dec 26) the page its button opens */ page?: string) => Promise<{ ok: true; id: string } | { ok: false; why: string }>
  /** (Dec 8) Google Maps (the real app, once its key is in): suggestions for an address as it's typed */
  places?: { suggest: (q: string, near?: { lat: number; lng: number } | null) => Promise<{ ok: true; list: { id: string; text: string; main: string; sub: string }[] } | { ok: false; why: string; detail?: string }>
    /** (Dec 8, evening) where an address is (the day's route) — near where you are when that's known */
    locate?: (q: string, near?: { lat: number; lng: number } | null) => Promise<{ ok: true; pt: { lat: number; lng: number } | null; address?: string } | { ok: false; why: string; detail?: string }>
    /** (Dec 9, 22:47) a Google Maps link with no spot in it (a short link): where it points */
    pin?: (url: string) => Promise<{ ok: true; pt: { lat: number; lng: number } } | { ok: false; why: string; detail?: string }>
    /** (Dec 14) where many addresses are, in one go (the Reports map) — up to 60 */
    locateMany?: (list: string[], near?: { lat: number; lng: number } | null, box?: { s: number; w: number; n: number; e: number } | null) => Promise<{ ok: true; pts: ({ lat: number; lng: number } | null)[] } | { ok: false; why: string; detail?: string }> }
  /** (Dec 14) new houses being built in these New Jersey towns (the state's permit list and parcel map) */
  newHouses?: (towns: string[], since?: string) => Promise<{ ok: true; houses: import('@/lib/njhouses').NjHouse[]; found: number; missed?: string } | { ok: false; why: string; detail?: string }>
  /** QuickBooks (the real app): is it connected, connect it (the admin), and every invoice and payment — the server
   *  does the talking, the tokens never come to the browser */
  qb?: {
    status: () => Promise<QbStatus>
    /** `link` (Dec 9): a link for the company's QuickBooks admin to connect it — two days, once */
    connect: (o?: { link?: boolean }) => Promise<{ ok: true; url: string; until?: string } | { ok: false; why: string; detail?: string }>
    disconnect: () => Promise<{ ok: boolean; why?: string }>
    items: () => Promise<{ ok: true; items: { id: string; name: string; type: string; /** (Dec 28) its price there */ price?: number }[] } | { ok: false; why: string; detail?: string }>
    /** (Dec 28) who a job's invoices go to there. Optional: an older server doesn't have it */
    mails?: (d: { ids?: string[]; builder?: string }) => Promise<({ ok: true } & import('@/lib/qbmails').BillMails) | { ok: false; why: string; detail?: string }>
    /** (Dec 28) the invoices made there lately, by anyone. Optional: an older server doesn't have it */
    recent?: (since: string) => Promise<{ ok: true; invoices: import('@/lib/quickbooks').QbSaleInv[] } | { ok: false; why: string; detail?: string }>
    push: (inv: InvoiceIn) => Promise<InvoiceOut>
    send: (d: { id: string; to: string; cc?: string[]; from?: string; replyTo?: string[]; subject?: string; html?: string; file?: string; kind?: 'invoice' | 'estimate' }) => Promise<{ ok: true; via: 'tileos' | 'quickbooks' } | { ok: false; why: string; detail?: string }>
    pay: (d: { invoiceId: string; customerId: string; amount: number; date?: string; ref?: string; note?: string }) => Promise<{ ok: true; id: string } | { ok: false; why: string; detail?: string }>
    pull: (ids: string[]) => Promise<{ ok: true; invoices: { id: string; balance: number; total: number; doc?: string; sync: string }[] } | { ok: false; why: string; detail?: string }>
    /** what we paid each vendor (bills and checks) since a day — read only. Optional: an older server doesn't have it */
    bills?: (since?: string) => Promise<{ ok: true; since: string; vendors: { id: string; name: string }[]; bills: QbPaid[]; invoices?: QbBilled[] } | { ok: false; why: string; detail?: string }>
    /** (Dec 7) every estimate with its lines — the scope of work comes from them. Read only. Optional: an older server doesn't have it */
    /** (Dec 25) an estimate marked lost in QuickBooks, or back to pending */
    /** (Dec 25) an installer's PO into QuickBooks */
    po?: (d: import('@/lib/quickbooks').PoIn) => Promise<import('@/lib/quickbooks').PoOut>
    markEstimate?: (id: string, lost: boolean, /** accepted: they said yes */ got?: boolean, /** where it stood when it was looked at */ from?: string) => Promise<{ ok: true; status: string } | { ok: false; why: string; detail?: string }>
    estimates?: (since?: string) => Promise<{ ok: true; estimates: QbEst[] } | { ok: false; why: string; detail?: string }>
    /** (Dec 27) an estimate written here: one that's there opened to be changed, what's written put there, and its PDF */
    openEstimate?: (id: string) => Promise<{ ok: true; est: import('@/lib/estlines').OpenEst } | { ok: false; why: string; detail?: string }>
    writeEstimate?: (d: import('@/lib/qbestimate').WriteEst) => Promise<{ ok: true; est: QbEst; sync: string } | { ok: false; why: string; detail?: string }>
    estimatePdf?: (id: string) => Promise<{ ok: true; pdf: string } | { ok: false; why: string; detail?: string }>
    /** (Dec 9) every customer there (a job under a customer), with its address, and what each was invoiced — to bring
     *  projects in. Read only. Optional: an older server doesn't have it */
    jobs?: () => Promise<{ ok: true; customers: QbCust[]; invoices: QbInv[] } | { ok: false; why: string; detail?: string }>
    /** (Dec 14) Reports: what was invoiced and paid, what's still open, every estimate, and each customer's builder. Read
     *  only. Optional: an older server doesn't have it */
    sales?: (since?: string) => Promise<({ ok: true } & QbSales) | { ok: false; why: string; detail?: string }>
  }
  /** email from the app itself (the real app, once it's set up in Lovable): purchase orders to suppliers, a test */
  /** (Dec 28) the logo on every email, changed (a small PNG as data): back, which one it is now */
  mailLogo?: (png: string) => Promise<{ ok: true; v: string } | { ok: false; why: string }>
  mail?: {
    status: () => Promise<MailStatus>
    send: (m: MailIn) => Promise<{ ok: true; id: string; from: string; threaded?: boolean } | { ok: false; why: string }>
  }
  /** pull down to refresh (the real app): send what's waiting, bring the newest down — 'offline' with no signal */
  refresh?: () => Promise<'ok' | 'offline' | 'none'>
  /** notifications on this device (the real app): our public push key, this device on or off, a test to my devices */
  push?: {
    key: () => Promise<{ ok: true; key: string } | { ok: false; why: string }>
    save: (d: { endpoint: string; p256dh: string; auth: string; person: string; tz?: string }) => Promise<{ ok: true } | { ok: false; why: string }>
    drop: (endpoint: string) => Promise<{ ok: boolean }>
    test: () => Promise<{ ok: true; sent: number; ticking?: boolean } | { ok: false; why: string }>
  }
} = { cloud: false, admin: true, home: 'owner' }
/* the checks (dev only) look at what the real app shows */
if (import.meta.env.DEV && typeof window !== 'undefined') (window as any).__REAL = REAL
/** what the app says with no signal */
export const OFFLINE_WORDS = 'No signal. What you do is kept on this phone and goes up by itself when you’re back online'
/** the signed-in person, when they're on the team */
const myKey = (team: { key: string }[]) => (REAL.me && team.some((m) => m.key === REAL.me) ? REAL.me : undefined)
/** the admin is looking through someone else's eyes (another login, or another person on their own login) */
export function awayFromMe(s: { role: Role; team: { key: string }[] }) {
  if (!REAL.admin) return false
  if (s.role !== REAL.home) return true
  const me = myKey(s.team)
  return !!me && meOf(s.role) !== me
}
/** (Dec 28) who's really doing it: the one signed in, also while the admin looks at someone else's view. What goes to a
 *  client, and its record, is in this one's name */
export const realMe = (s: { role: Role; team: { key: string }[] }): PersonKey => (awayFromMe(s) && myKey(s.team)) || meOf(s.role)
/** back to your own view */
export function backToMe() {
  const s = useStore.getState()
  const me = myKey(s.team)
  if (me) signInAs(me)
  if (useStore.getState().role !== REAL.home) s.setRole(REAL.home)
}
let status: SaveStatus = { where: OFF ? 'none' : 'browser', mode: 'sample', saving: false }
const listeners = new Set<() => void>()
const setStatus = (p: Partial<SaveStatus>) => { status = { ...status, ...p }; listeners.forEach((f) => f()) }
export const setSaveStatus = setStatus
/** a "sample" note on amounts — only while the sample is open (a clean start and the real app use real prices) */
export const smp = (t: string) => (status.mode === 'sample' && status.where !== 'cloud' ? t : '')
export function useSaveStatus() {
  return React.useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f) }, () => status)
}

/* ---------------- relative days → real days ---------------- */
const WD = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const REL = /^(Today|Tomorrow|Yesterday|Just now|Now|Mon|Tue|Wed|Thu|Fri|Sat|Sun|Next Mon|This week|In 2 weeks|\d+ days? late)$/
/* fields where a weekday is a repeating day, not a date */
const KEEP_KEYS = new Set(['repeatAt', 'label', 'title', 'name', 'kind', 'text', 'short'])
function isoAt(label: string, ref: string): string | undefined {
  const l = label.toLowerCase()
  if (l === 'today' || l === 'now' || l === 'just now') return ref
  if (l === 'tomorrow') return addDays(ref, 1)
  if (l === 'yesterday') return addDays(ref, -1)
  if (l === 'next mon') { let d = addDays(ref, 1); while (dow(d) !== 1) d = addDays(d, 1); return d }
  if (l === 'in 2 weeks') return addDays(ref, 14)
  if (l === 'this week') { let d = ref; while (dow(d) !== 5) d = addDays(d, 1); return d }
  const late = l.match(/^(\d+) days? late$/)
  if (late) return addDays(ref, -Number(late[1]))
  const wd = WD.indexOf(l)
  if (wd >= 0) { let d = ref; while (dow(d) !== wd) d = addDays(d, 1); return d }
  return undefined
}
export function redate<T>(x: T, ref: string, key = ''): T {
  if (typeof x === 'string') {
    if (KEEP_KEYS.has(key) || !REL.test(x)) return x
    const iso = isoAt(x, ref)
    return (iso ? pickedLabel(iso) : x) as unknown as T
  }
  if (Array.isArray(x)) return x.map((v) => redate(v, ref, key)) as unknown as T
  if (x && typeof x === 'object') {
    const out: Record<string, unknown> = {}
    Object.entries(x as Record<string, unknown>).forEach(([k, v]) => (out[k] = redate(v, ref, k)))
    return out as T
  }
  return x
}

/* ---------------- numbers carry on after the saved ones ---------------- */
export function seedCounters(json: string) {
  const max = (re: RegExp) => { let m = 0; for (const x of json.matchAll(re)) m = Math.max(m, Number(x[1])); return m }
  seedTasks(max(/"id":"n(\d+)"/g))
  seedLines(max(/"id":"el(\d+)"/g))
  seedRefs(max(/"ref":"#(\d+)"/g), max(/PO-(\d+)/g))
}

/* ---------------- where it's kept ---------------- */
interface Backend {
  where: 'account' | 'browser'
  read(): Promise<Saved | null>
  write(changed: Record<string, string>, meta: Meta): Promise<Meta>
}
function readBrowser(): Saved | null {
  try {
    const raw = localStorage.getItem(LS)
    if (!raw) return null
    const o = JSON.parse(raw)
    return o?.meta?.v === V && o.json ? (o as Saved) : null
  } catch { return null }
}
const browser: Backend = {
  where: 'browser',
  async read() { return readBrowser() },
  async write(changed, meta) {
    try {
      const cur = readBrowser() || { meta, json: {} }
      Object.assign(cur.json, changed)
      cur.meta = meta
      localStorage.setItem(LS, JSON.stringify(cur))
    } catch { /* private window or full — the account copy still has it */ }
    return meta
  },
}
function account(db: any, uid: string): Backend {
  const col = db.collection('data/users/' + uid)
  const metaRef = col.doc('tileos')
  const part = (k: string, gen: number, i: number) => col.doc(`tileos~${k}~${gen}~${i}`)
  return {
    where: 'account',
    async read() {
      const m = await metaRef.get()
      if (!m.exists) return null
      const meta = m.data() as Meta
      if (meta?.v !== V || !meta.keys) return null
      const json: Record<string, string> = {}
      for (const [k, { gen, n }] of Object.entries(meta.keys)) {
        const parts = await Promise.all(Array.from({ length: n }, (_, i) => part(k, gen, i).get()))
        if (parts.some((p: any) => !p.exists)) return null
        json[k] = parts.map((p: any) => (p.data() as { s: string }).s).join('')
      }
      return { meta, json }
    },
    async write(changed, meta) {
      const next: Meta = { ...meta, keys: { ...meta.keys } }
      const old: [string, number, number][] = []
      for (const [k, str] of Object.entries(changed)) {
        const gen = (meta.keys[k]?.gen || 0) + 1
        const n = Math.max(1, Math.ceil(str.length / CHUNK))
        for (let i = 0; i < n; i++) await part(k, gen, i).set({ s: str.slice(i * CHUNK, (i + 1) * CHUNK) })
        if (meta.keys[k]) for (let i = 0; i < meta.keys[k].n; i++) old.push([k, meta.keys[k].gen, i])
        next.keys[k] = { gen, n }
      }
      await metaRef.set(next as unknown as Record<string, unknown>)
      for (const [k, g, i] of old) { try { await part(k, g, i).delete() } catch { /* cleaned up next time */ } }
      return next
    },
  }
}

/* ---------------- turning saved text back into data ---------------- */
function build(saved: Saved): Data {
  const base = saved.meta.mode === 'fresh' ? freshData(initialData()) : initialData()
  const out: any = pickData(base)
  let all = ''
  DATA_KEYS.forEach((k) => {
    const str = saved.json[k]
    if (str == null) return
    try { out[k] = JSON.parse(str); all += str } catch { /* keep the default for a broken part */ }
  })
  seedCounters(all)
  return saved.meta.day && saved.meta.day !== TODAY ? redate(out as Data, saved.meta.day) : (out as Data)
}

/* ---------------- the saving loop ---------------- */
let meta: Meta = { v: V, day: TODAY, at: 0, mode: 'sample', keys: {} }
let last: Record<string, string> = {}
const dirty = new Set<string>()
let timer: number | undefined
let running = false
let backends: Backend[] = []
let quiet = false

function markAll() { DATA_KEYS.forEach((k) => dirty.add(k)) }
function schedule(ms = 900) {
  if (OFF) return
  window.clearTimeout(timer)
  timer = window.setTimeout(flush, ms)
}
async function flush() {
  if (running) { schedule(600); return }
  const st = useStore.getState() as any
  const changed: Record<string, string> = {}
  dirty.forEach((k) => {
    const str = JSON.stringify(st[k] ?? null)
    if (str !== last[k]) changed[k] = str
  })
  dirty.clear()
  if (!Object.keys(changed).length) return
  running = true
  setStatus({ saving: true })
  const nextMeta: Meta = { ...meta, day: TODAY, at: Date.now() }
  try {
    for (const b of backends) {
      const m = await b.write(changed, { ...nextMeta, keys: b.where === 'account' ? meta.keys : nextMeta.keys })
      if (b.where === 'account') nextMeta.keys = m.keys
    }
    meta = nextMeta
    Object.assign(last, changed)
    setStatus({ saving: false, at: meta.at, problem: undefined })
  } catch (e: any) {
    if (e?.code === 'invalid_argument' || e?.code === 'revoked' || e?.code === 'not_granted') {
      /* this viewer can't keep data on the account — this browser keeps it */
      backends = backends.filter((b) => b.where !== 'account')
      Object.assign(last, changed)
      setStatus({ saving: false, where: 'browser', at: Date.now(), problem: undefined })
    } else {
      Object.keys(changed).forEach((k) => dirty.add(k))
      setStatus({ saving: false, problem: e?.code === 'quota_exceeded' ? 'Your saved test is full. Start fresh to make room' : 'Couldn’t save just now · trying again' })
      if (e?.code !== 'quota_exceeded') schedule(4000)
    }
  } finally {
    running = false
  }
}

/** before the first screen: open the test saved in this browser, if there is one */
export function openSavedNow() {
  if (OFF) return
  const saved = readBrowser()
  if (!saved) {
    /* the first time: a clean slate with the company's own items — the sample is one tap away (Settings → Test data) */
    quiet = true
    useStore.getState().replaceData(freshData(pickData(useStore.getState())))
    quiet = false
    meta = { ...meta, mode: 'fresh' }
    setStatus({ mode: 'fresh' })
    return
  }
  quiet = true
  useStore.getState().replaceData(build(saved))
  quiet = false
  meta = { ...saved.meta, keys: {} }
  setStatus({ mode: saved.meta.mode, at: saved.meta.at })
  /* the browser copy is now what's on screen */
  const st = useStore.getState() as any
  DATA_KEYS.forEach((k) => (last[k] = saved.meta.day === TODAY && saved.json[k] != null ? saved.json[k] : JSON.stringify(st[k] ?? null)))
  if (saved.meta.day !== TODAY) markAll()
}

/** after the first screen: keep saving, and pick up the account copy when the page runs on claude.ai */
export async function startSaving() {
  if (OFF) return
  backends = [browser]
  useStore.subscribe((st: any, prev: any) => {
    if (quiet) return
    let any = false
    DATA_KEYS.forEach((k) => { if (st[k] !== prev[k]) { dirty.add(k); any = true } })
    if (any) schedule()
  })
  if (dirty.size) schedule(300)
  const c = (window as any).claude
  if (!c?.use) return
  try {
    const [db, user] = await Promise.all([c.use('db'), c.use('user')])
    const uid = db && user ? await user.id() : null
    if (!db || !uid) return
    const acc = account(db, uid)
    const saved = await acc.read().catch(() => null)
    backends = [browser, acc]
    setStatus({ where: 'account' })
    if (saved && saved.meta.at > (meta.at || 0)) {
      /* the account copy is newer — it was changed on another device */
      quiet = true
      useStore.getState().replaceData(build(saved))
      quiet = false
      meta = saved.meta
      const st = useStore.getState() as any
      last = {}
      DATA_KEYS.forEach((k) => (last[k] = saved.meta.day === TODAY && saved.json[k] != null ? saved.json[k] : JSON.stringify(st[k] ?? null)))
      if (saved.meta.day !== TODAY) markAll()
      DATA_KEYS.forEach((k) => { if (saved.json[k] == null) dirty.add(k) })
      setStatus({ mode: saved.meta.mode, at: saved.meta.at })
      const hadLocal = !!readBrowser()
      await browser.write(saved.json, saved.meta)
      showPop({ title: hadLocal ? 'Picked up your latest changes' : 'Your saved test is open', sub: 'It’s saved to your account, so it’s the same on your phone and your computer.' })
      if (dirty.size) schedule(300)
    } else if (saved) {
      meta = { ...meta, keys: saved.meta.keys }
      if (meta.at) { markAll(); last = {}; schedule(300) }
    } else if (meta.at) {
      /* first time on the account: copy the test up */
      last = {}
      markAll()
      schedule(300)
    }
  } catch { /* stays saved in this browser */ }
}

/* ---------------- the buttons ---------------- */
function restart(d: Data, mode: SaveMode) {
  const keepRole = useStore.getState().role
  useStore.getState().replaceData(d)
  useStore.getState().setRole(keepRole)
  meta = { ...meta, mode }
  setStatus({ mode })
  seedCounters(JSON.stringify(d))
  markAll()
  schedule(200)
}
/** no projects, estimates, tasks or clients — the team, logins, items and settings stay (the preview only: the real
 *  app's data is the company's, and the sample never goes near it) */
export function startFresh() {
  if (status.where === 'cloud') return
  restart(freshData(pickData(useStore.getState())), 'fresh')
  showPop({ title: 'Clean slate', sub: 'No projects, estimates, tasks or clients. Your team, items and settings stayed. Start with + New → Estimate.' })
}
export function bringBackSample() {
  if (status.where === 'cloud') return
  restart(initialData(), 'sample')
  showPop({ title: 'The sample is back', sub: 'Every sample project, estimate and task, as they were.' })
}

/* ---------------- the real app: a look at the sample ---------------- */
const SAMPLE_FLAG = 'tileos-sample-look'
/** the admin asked to see the app full of sample projects (the real app) — it opens without the company's data */
export const wantsSampleLook = () => { try { return sessionStorage.getItem(SAMPLE_FLAG) === '1' } catch { return false } }
/** the admin chose "start with my own projects" — the sample stops opening on its own while the company is empty */
export const declinedSample = () => { try { return localStorage.getItem(SAMPLE_FLAG) === '0' } catch { return false } }
export function lookAtSample() { try { sessionStorage.setItem(SAMPLE_FLAG, '1') } catch { /* no storage */ } location.hash = '#/today'; location.reload() }
export function leaveSample() { try { sessionStorage.removeItem(SAMPLE_FLAG); localStorage.setItem(SAMPLE_FLAG, '0') } catch { /* no storage */ } location.hash = '#/today'; location.reload() }
