/* (Dec 22) WhatsApp in, in the office's app. Each message that came to the company's WhatsApp number (an Inbox line the
 * server kept, lib/whatsapp.server) is gone through once, by the admin's app: who it's from (the number of someone on
 * the team, an installer or a client — else the number), its photos, videos and voice note kept with the company's
 * files, a voice note written down, and what it asks for made by the AI — the same as saying it on + New and tapping OK
 * (one Undo takes it back). The line in the Inbox says who and what, and how many to-dos it made. */
import { useStore } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { PEOPLE, crewInfo, type PersonKey } from '@/tileos/data/model'
import type { Notice } from '@/tileos/data/work'
import type { WaFile } from '@/lib/wajob'
import { waFiles, putFiles, settle } from './wafiles'

const S = () => useStore.getState()
const ten = (p?: string) => (p || '').replace(/\D/g, '').slice(-10)
const shown = (p?: string) => { const d = ten(p); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : p || 'Someone' }
/** who a phone number is: someone on the team, an installer, someone on a project (its manager, the homeowner), a
 *  client's contact — else the number itself. of: the client they're with */
export function whoByPhone(s: ReturnType<typeof S>, phone?: string, said?: string): { key?: PersonKey; name: string; of?: string } {
  const d = ten(phone)
  if (d) {
    const m = s.team.find((x) => ten(x.phone) === d || (x.more || []).some((r) => r.kind === 'phone' && ten(r.value) === d))
    if (m) return { key: m.key, name: PEOPLE[m.key]?.name || m.first }
    const c = Object.entries(crewInfo).find(([, x]) => ten(x.phone) === d || (x.more || []).some((r) => r.kind === 'phone' && ten(r.value) === d))
    if (c) return { key: c[0] as PersonKey, name: PEOPLE[c[0] as PersonKey]?.name || c[0] }
    for (const j of Object.values(s.jobs)) { const k = j.contacts?.find((x) => ten(x.phone) === d); if (k?.name) return { name: k.name, of: j.client && j.client !== k.name ? j.client : undefined } }
    const cl = Object.values(s.clients || {}).find((x: any) => ten(x?.phone) === d || (x?.contacts || []).some((k: any) => ten(k?.phone) === d)) as any
    const k = (cl?.contacts || []).find((x: any) => ten(x?.phone) === d)?.name as string | undefined
    if (cl) return k && k !== cl.name ? { name: k, of: cl.name } : { name: cl.name }
  }
  return { name: said?.trim() || shown(phone) }
}
/** (Dec 23) taken by another screen: this one leaves it alone (that one writes what it made) */
const others = new Set<string>()
/* (Dec 31, 8:03, Jacob: "People forget, instead the system should do things on their own") the server makes them, whether or not anyone has Tile
   OS open (lib/watodo.server): every minute, and asked from here the moment one comes. A phone put away in the middle can't lose one any more.
   Only what it didn't get to in six minutes, or when it has no AI to ask, is gone through here, as before */
const LATE = 6 * 60_000
let server = true
const came = (n: Notice) => Date.parse(n.wa?.at || '') || 0
const theirs = (n: Notice) => server && !!REAL.waTodo && !n.id.startsWith('wa.try') && Date.now() - came(n) < LATE
const unread = (n: Notice) => !!n.wa && !n.wa.done && !n.wa.echo && !others.has(n.id)
const pending = (n: Notice) => unread(n) && !theirs(n)
let asking: ReturnType<typeof setTimeout> | null = null
/** the server, asked now: once he has stopped writing for a moment (it waits for the same) */
function askServer(again: () => void) {
  const l = REAL.cloud && server && REAL.waTodo ? S().notices.filter((n) => unread(n) && theirs(n)) : []
  if (asking) { clearTimeout(asking); asking = null }
  if (!l.length) return
  const last = Math.max(...l.map(came)), wait = last + 26_000 - Date.now()
  /* asked already, and it's on it: looked at again when it had its time */
  asking = setTimeout(() => { asking = null; if (wait <= 0) return again(); void REAL.waTodo!().then((r) => { if (r && !r.can) { server = false; again() } }).catch(() => undefined) }, wait > 0 ? wait : Math.max(1000, last + LATE + 2000 - Date.now()))
}
let busy = false
async function goThrough() {
  if (busy || !REAL.cloud || !REAL.admin || !S().notices.some(pending)) return
  busy = true
  try {
    for (const n of S().notices.filter(pending).slice(0, 6)) {
      /* (Dec 23, Jacob's test: one message, the same to-do three times — three screens open) taken on the server first:
         only one screen gets it; the others leave it to that one */
      const mine = REAL.waClaim ? await REAL.waClaim(n.id).catch(() => null) : true
      /* (the server not reached: tried again the next time) */
      if (mine === null) continue
      if (!mine) { others.add(n.id); continue }
      S().commit((s) => { const x = s.notices.find((y) => y.id === n.id); if (x?.wa) x.wa.done = true }, undefined, { undo: false })
      const wa = n.wa!
      const who = whoByPhone(S(), wa.from, wa.name)
      /* (Dec 27) a voice note the server wrote down already */
      let words = (wa.body || wa.heard || '').trim()
      const files: WaFile[] = []
      const have = new Set(waFiles(n).map((f) => f.i))
      for (const [i, m] of (wa.media || []).entries()) {
        /* (here already, from the server's turn: only a voice note is asked for again, to write it down) */
        if (have.has(i) && !/audio|voice/.test(m.type || wa.type || '')) continue
        const r = REAL.waMedia ? await REAL.waMedia({ notice: n.id, n: i }).catch(() => null) : null
        if (!r || !r.ok) continue
        files.push(r.file)
        /* a voice note: in words */
        if (r.audio && REAL.waHear && !wa.heard) { const t = (await REAL.waHear(r.audio, r.file.type).catch(() => '')).trim(); if (t) words = words ? `${words} ${t}` : t }
      }
      let made: { t: 'task' | 'punch'; id: string; jobId: string }[] = []
      /* (Dec 23) what the installer or the GC should hear about it — to pass on, with one tap */
      const tell: { to: string; name: string; phone?: string; text: string }[] = []
      if (words) { try { const { captureAuto } = await import('./capture'); made = await captureAuto(words, who.name, { phone: shown(wa.from), known: !!who.key, tell }) } catch { /* left as a message to read */ } }
      S().commit((s) => {
        const x = s.notices.find((y) => y.id === n.id)
        if (!x || !x.wa) return
        x.text = `${who.name}: ${words || x.text}${made.length ? ` · ${made.length === 1 ? '1 to-do' : `${made.length} to-dos`} made` : ''}`
        if (who.key) x.by = who.key
        if (made[0]?.jobId && !x.jobId) x.jobId = made[0].jobId
        putFiles(x.wa, files)
        x.wa = { ...x.wa, done: true, heard: words !== (wa.body || '').trim() ? words : x.wa.heard, made: made.map((m) => m.id), ...(tell.length ? { tell } : {}) }
      }, undefined, { undo: false })
    }
  } finally { busy = false }
}
let watching = false
export function watchWhatsApp() {
  if (watching) return
  watching = true
  /* gone through, then their photos and videos put in the project they're about (features/wafiles) */
  const go = () => { t = null; askServer(go); void goThrough().then(settle) }
  let t: ReturnType<typeof setTimeout> | null = setTimeout(go, 5000)
  useStore.subscribe((st, prev) => { if (st.notices !== prev.notices && !t) t = setTimeout(go, 1500) })
}
