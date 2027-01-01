/* Email that goes out from Tile OS itself (the real app, once email is set up in Lovable): a purchase order to the
 * supplier when it's sent or changed, an installer's PO to him, the revised tile quantities to the designer or GC.
 * It comes from the address Settings → Email has for "Everything else" (else the person sending it), copying who it
 * says there; replies go back to that address. When it can't go — no email for them, email not set up — the PO says
 * so on its window, which has "Email it". */
import { useStore, meOf, clockNow, addHist, type Store } from '@/tileos/store'
import { REAL, PUBLISHED } from '@/tileos/lib/save'
import { showPop } from '@/tileos/lib/pop'
import { NOW, TOMORROW, TODAY, md, isoFromLabel, dayLongFull } from '@/tileos/lib/today'
import { isVideoFile } from '@/tileos/lib/files'
import type { VisitSnap } from '@/lib/visittypes'
import { roomStage, ROOM_STAGES } from './progress'
import { fmtMoney, PEOPLE, crewInfo, type PersonKey } from '@/tileos/data/model'
import type { PO } from '@/tileos/data/work'
import type { IPO } from '@/tileos/data/field'
import { matBy } from './flows'
import { crewMailCompose, faceColors } from '@/tileos/lib/crewmail'
import { briefMail, mailCard, mailFrame, mailParas, mailTable as table, sizeOf } from '@/lib/mailkit'
import { fillBody, fillSubject, signOf, wordsOf } from '@/tileos/lib/mailwords'
import { lookOf, makeMail } from './mailmake'
import { sumOf } from '@/lib/poline'

/** the real app, with email from Tile OS switched on in Lovable (if it isn't, sending says so) */
export const mailLive = () => !!REAL.mail && REAL.cloud
const EMAIL = /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/
const clean = (list: (string | undefined)[]) => Array.from(new Set(list.map((x) => (x || '').trim().toLowerCase()).filter((x) => EMAIL.test(x))))
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const money = (n: number) => fmtMoney(n, { cents: n % 1 !== 0 })
const frame = (inner: string) => mailFrame(inner, lookOf(useStore.getState().rules))
/** what every email ends with (Settings → Email) */
const signed = (s: Store, name: string) => fillBody(signOf(s.rules), { 'my name': name })

/** who an email from Tile OS comes from, who's copied, and the signature */
function sender(s: Store) {
  const mail = s.rules.email || {}
  const me = meOf(s.role)
  const mine = s.team.find((x) => x.key === me)
  const addr = mail.other || REAL.email || mine?.email || ''
  const name = PEOPLE[me]?.name || 'Cobblestone Tile'
  return { from: addr ? `${mail.other ? 'Cobblestone Tile' : `${name} · Cobblestone Tile`} <${addr}>` : '', replyTo: addr ? [addr] : [], cc: clean([...(mail.cc || []), ...(mail.ccOther || [])]), name, me, phone: mine?.phone }
}
/** (Dec 9, 23:13) a store's name, the part that says which one: "Infinity Tiles", "Infinity Tile LLC" and "Infinity"
 *  are the same store */
const coreName = (n: string) => n.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ')
  .replace(/\b(?:the|tiles?|stone|llc|inc|co|corp|corporation|company|ltd|supply|supplies|group|and)\b/g, ' ').replace(/\s+/g, ' ').trim()
/** the supplier a name means: the very name, else the one whose name says the same store (only when it's just one) */
export function supplierNamed<T extends { name: string }>(list: T[] | undefined, name: string): T | undefined {
  const all = list || []
  const n = (name || '').trim().toLowerCase()
  if (!n) return undefined
  const exact = all.find((x) => x.name.trim().toLowerCase() === n)
  if (exact) return exact
  const c = coreName(name)
  if (!c) return undefined
  const same = all.filter((x) => coreName(x.name) === c)
  return same.length === 1 ? same[0] : undefined
}
/** a supplier's emails (Suppliers → their page): (Dec 9, 23:13) every one of them — POs go to all */
export function supplierEmails(s: Pick<Store, 'suppliers'>, name: string): string[] {
  const sup = supplierNamed(s.suppliers, name)
  if (!sup) return []
  return clean([sup.email, ...(sup.more || []).filter((r) => r.kind === 'email').map((r) => r.value)]).slice(0, 6)
}
/** an installer's email (his page under Installers) */
export function installerEmails(s: Pick<Store, 'team'>, crew: PersonKey): string[] {
  const m = s.team.find((x) => x.key === crew)
  const ci = crewInfo[crew]
  return clean([m?.email, ci?.email, ...[...(m?.more || []), ...(ci?.more || [])].filter((r) => r.kind === 'email').map((r) => r.value)]).slice(0, 2)
}

/* every email: the company's logo on top, the message, the company's name under it (lib/mailkit: the server's are the same) */
/** (Dec 25, Jacob: "it shows up the name and the actual address… which makes it look horrible") a job in an email is
 *  its street address, said once — never our name for it beside it (a vendor needs where to go). No address: its name */
export const siteOf = (j?: { name: string; address?: string } | null) => (j ? (j.address || '').trim() || j.name : '')
type Pic = { filename: string; content: string; content_id?: string; content_type?: string }
async function go(m: { to: string[]; subject: string; html: string; text?: string; attachments?: Pic[]; /** a reply: the emails already on its thread */ thread?: string[]; /** (Dec 9, 23:13) copied besides who Settings copies */ cc?: string[]; /** a test: nobody's copied */ alone?: boolean }, s: Store): Promise<{ ok: true; from: string; id: string; threaded?: boolean } | { ok: false; why: string }> {
  if (!REAL.mail) return { ok: false, why: 'Email isn’t set up in the app yet' }
  const who = sender(s)
  if (!who.from) return { ok: false, why: 'No address to send it from. Add one in Settings → Email' }
  const r = await REAL.mail.send({ from: who.from, to: m.to, cc: m.alone ? [] : clean([...who.cc, ...(m.cc || [])]).filter((x) => !m.to.includes(x)), replyTo: who.replyTo, subject: m.subject, html: m.html, text: m.text, ...(m.attachments?.length ? { attachments: m.attachments } : {}), ...(m.thread?.length ? { thread: m.thread } : {}) }).catch(() => ({ ok: false as const, why: 'Couldn’t reach the server' }))
  if (!r.ok) return { ok: false, why: r.why === 'nokey' ? 'Email isn’t set up in Lovable yet (the Resend key)' : r.why }
  return { ok: true, from: r.from, id: r.id, threaded: r.threaded }
}

/** an email written elsewhere (the day's updates): the same way out */
export const mailOut = go

/* ---------------- a purchase order to the supplier ---------------- */
/** the day it's needed on site, as a date (an email is read later — never “Today” or “Thu”) */
function neededOn(p: PO) {
  const w = (p.eta || '').replace(/^Asked for /, '').replace(/^Was /, '').trim()
  const iso = w ? isoFromLabel(w) : ''
  return iso ? md(iso) : w
}
/** a message typed in a box, as the email's paragraphs — a blank line between paragraphs, a line break kept */
const paras = mailParas
/** a tile's photo in the email, next to its line: the picture goes along with it, shown in place */
function tilePic(s: Store, jobId: string, tag?: string): Pic | null {
  const photo = tag ? s.tiles[jobId]?.[tag]?.photo : undefined
  const m = photo && /^data:(image\/[a-z+]+);base64,(.+)$/i.exec(photo)
  if (!m || !tag) return null
  return { filename: `${tag}.${m[1].split('/')[1].replace('jpeg', 'jpg')}`, content: m[2], content_id: `tile-${tag.replace(/[^a-z0-9-]/gi, '')}`, content_type: m[1] }
}
/** (Dec 9, 22:55) why we're ordering, as the store reads it: "Came broken · 3 boxes cracked" — a first order says
 *  nothing */
export const whyForStore = (why?: string) => ((why || '').trim() && !/^first order\b/i.test((why || '').trim()) ? (why || '').trim() : '')
/** (Dec 9, 23:13) the contractor's people on a job (its client: their contacts and the main email) — a copy of the tile
 *  order can go to them. Their billing people aren't picked by themselves */
export function orderPeople(s: Pick<Store, 'jobs' | 'clients'>, jobId: string): { email: string; name: string; role?: string; billing: boolean }[] {
  const job = s.jobs[jobId]
  const c = job ? s.clients[job.clientId] : undefined
  if (!c) return []
  const billing = (r?: string) => /bill|account|payable|\bap\b|invoice|financ/i.test(r || '')
  const seen = new Set<string>()
  return [...(c.contacts || []).map((x) => ({ name: x.name, role: x.role, email: x.email })), ...(c.email ? [{ name: c.name, role: undefined as string | undefined, email: c.email }] : [])].flatMap((x) => {
    const e = (x.email || '').trim().toLowerCase()
    if (!EMAIL.test(e) || seen.has(e)) return []
    seen.add(e)
    return [{ email: e, name: (x.name || '').trim() || e, ...(x.role ? { role: x.role } : {}), billing: billing(x.role) }]
  })
}
/** (Dec 9, 22:55) who's copied on an order's email (Settings → Email: Everything else, and anyone copied on every email) */
export function orderCc(s: Store): string[] { return sender(s).cc }
/** what a PO says to the store — the words of the email (typed over on the review) — before the lines */
export function poWords(s: Store, p: PO, o: { changed?: boolean; many?: boolean } = {}): { subject: string; message: string } {
  const j = s.jobs[p.jobId]
  const who = sender(s)
  const needed = neededOn(p)
  const tile = p.kind === 'tile'
  const priced = !tile || p.paidBy === 'us'
  const intro = o.changed ? `${p.id} has changed. This replaces the one we sent before.`
    : p.more && !priced ? `We need more of the tile below${p.storeRef ? ` on order ${p.storeRef}` : ''}. Please add it and deliver it. Our reference is ${p.id}.`
    : p.more ? `Here is our purchase order ${p.id} for more of the same tile.`
    : tile && !priced ? `Please deliver the tile below${p.storeRef ? ` from order ${p.storeRef}` : ''}. Our reference is ${p.id}.`
      : `Here is our ${tile ? 'tile ' : ''}purchase order ${p.id}${p.storeRef ? ` (your order ${p.storeRef})` : ''}.`
  /* (Dec 28) the company's own words, on a plain order (one that changed, more of a tile: those say what it is) */
  const own = !o.changed && !tile && !p.more ? s.rules.mailWords?.po : undefined
  if (own) {
    const v = { supplier: o.many ? '' : p.supplier, project: siteOf(j), amount: money(p.amount), 'po number': p.id, 'needed by': needed, 'my name': who.name }
    const w = wordsOf(s.rules, 'po')
    return { subject: fillSubject(w.subject, v), message: `${fillBody(w.body, v)}\n\n${signed(s, who.name)}` }
  }
  const message = `${o.many ? 'Hi,' : `Hi ${p.supplier} team,`}\n\n${intro}\nPlease reply to confirm it and the delivery date, with ${p.id} in the subject.\n\n${signed(s, who.name)}`
  const subject = `${p.id}${o.changed ? ' (changed)' : ''}${p.more ? ' · more tile' : tile ? ' · tile' : ''}${p.storeRef ? ` · your order ${p.storeRef}` : ''} · ${siteOf(j)}${needed ? ` · needed ${needed}` : ''}`
  return { subject, message }
}
/** the whole email for a PO — the words (yours, or the usual ones), where it goes, and each line, a tile with its photo */
export function poMail(s: Store, p: PO, o: { changed?: boolean; subject?: string; message?: string } = {}) {
  const j = s.jobs[p.jobId]
  const words = poWords(s, p, o)
  const site = PEOPLE[matBy(s)]
  const sitePhone = s.team.find((x) => x.key === matBy(s))?.phone
  const needed = neededOn(p)
  const tile = p.kind === 'tile'
  const priced = !tile || p.paidBy === 'us'
  const pics: Pic[] = []
  const cell = 'padding:8px 6px;border-bottom:1px solid #ece8e1;vertical-align:middle'
  const head = (h: string, right?: boolean) => `<th style="text-align:${right ? 'right' : 'left'};padding:8px 6px;border-bottom:1px solid #d9d3c9;color:#5b5f68;font-weight:600">${esc(h)}</th>`
  const rows = p.lines.map((l) => {
    const pic = tilePic(s, p.jobId, l.tag)
    if (pic && !pics.some((x) => x.content_id === pic.content_id)) pics.push(pic)
    const img = pic ? `<img src="cid:${pic.content_id}" width="56" height="56" alt="${esc(l.tag)}" style="display:block;width:56px;height:56px;border-radius:6px;object-fit:cover;border:1px solid #e4dfd6">` : ''
    return `<tr>${tile ? `<td style="${cell};width:64px">${img}</td>` : ''}<td style="${cell}">${esc(l.item)}</td><td style="${cell};text-align:right;white-space:nowrap">${esc(l.qty)}</td>${priced ? `<td style="${cell};text-align:right">${l.price != null ? esc(money(l.price)) : ''}</td><td style="${cell};text-align:right">${l.price != null && l.n != null ? esc(money(l.price * l.n)) : ''}</td>` : ''}</tr>`
  }).join('\n')
  const cols = (tile ? 1 : 0) + 2 + (priced ? 2 : 0)
  const table = `<table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:14px 0;font-size:14px">
<tr>${tile ? head('') : ''}${head(tile ? 'Tile' : 'Item')}${head('Qty', true)}${priced ? head('Price', true) + head('Amount', true) : ''}</tr>
${rows}
${priced ? `<tr><td colspan="${cols - 1}" style="text-align:right;padding:10px 6px;font-weight:700">Total</td><td style="text-align:right;padding:10px 6px;font-weight:700">${esc(money(p.amount))}</td></tr>` : ''}
</table>`
  /* (Dec 9, 22:55) why we're ordering, in the email too — so the store knows what to expect (not a first order: that
     says nothing) */
  const why = whyForStore(p.why)
  const details = `<p style="margin:0"><b>PO:</b> ${esc(p.id)}<br><b>Job site:</b> ${esc(j?.address || (j?.pin ? j.pin.url : j?.name || ''))}${needed ? `<br><b>Needed on site:</b> ${esc(needed)}` : ''}${why ? `<br><b>Why:</b> ${esc(why)}` : ''}${site ? `<br><b>Site contact:</b> ${esc(site.name)}${sitePhone ? ` · ${esc(sitePhone)}` : ''}` : ''}${p.storeRef ? `<br><b>Your order:</b> ${esc(p.storeRef)}` : ''}</p>`
  const message = (o.message ?? words.message).trim()
  /* the words first (with the greeting and the sign-off), then the order itself */
  const ends = signed(s, sender(s).name)
  const parts = (message.endsWith(ends) ? message.slice(0, -ends.length).trim() : message).split(/\n\s*\n/)
  const sign = message.endsWith(ends) ? ends : parts.length > 1 && /^(thank|thanks|best|regards)/i.test(parts[parts.length - 1].trim()) ? parts.pop()! : ''
  const html = frame(`${paras(parts.join('\n\n'))}
${details}
${p.memo ? `<p>${esc(p.memo)}</p>` : ''}
${table}
${sign ? paras(sign) : ''}`)
  return { to: supplierEmails(s, p.supplier), subject: (o.subject ?? words.subject).trim() || words.subject, html, attachments: pics }
}
/** (Dec 24, Jacob: "Generate a clean supplier order organized by job address") one email to the supplier for several
 *  jobs: each job under its address — its PO number, the project, when it's needed, its lines and their total */
export function batchMail(s: Store, ps: PO[]) {
  const who = sender(s)
  const sup = ps[0].supplier
  const needed = neededOn(ps[0])
  const cell = 'padding:7px 6px;border-bottom:1px solid #ece8e1;vertical-align:middle'
  const head = (h: string, right?: boolean) => `<th style="text-align:${right ? 'right' : 'left'};padding:7px 6px;border-bottom:1px solid #d9d3c9;color:#5b5f68;font-weight:600">${esc(h)}</th>`
  const blocks = ps.map((p) => {
    const j = s.jobs[p.jobId]
    const rows = p.lines.map((l) => `<tr><td style="${cell}">${esc(l.item)}</td><td style="${cell};text-align:right;white-space:nowrap">${esc(l.qty)}</td><td style="${cell};text-align:right">${l.price != null ? esc(money(l.price)) : ''}</td><td style="${cell};text-align:right">${l.price != null && l.n != null ? esc(money(l.price * l.n)) : ''}</td></tr>`).join('\n')
    return `<div style="margin:22px 0 0;padding-top:14px;border-top:2px solid #e4dfd6">
<p style="margin:0;font-size:16px;font-weight:700">${esc(siteOf(j))}</p>
<p style="margin:2px 0 0;color:#5b5f68">${esc(p.id)}${needed ? ` · needed on site ${esc(needed)}` : ''}</p>
<table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:10px 0 0;font-size:14px"><tr>${head('Item')}${head('Qty', true)}${head('Price', true)}${head('Amount', true)}</tr>
${rows}
<tr><td colspan="3" style="text-align:right;padding:8px 6px;font-weight:700">${esc(p.id)} total</td><td style="text-align:right;padding:8px 6px;font-weight:700">${esc(money(p.amount))}</td></tr></table></div>`
  }).join('\n')
  const total = ps.reduce((n, p) => n + p.amount, 0)
  const html = frame(`${paras(`Hi ${sup} team,\n\nHere is our order for ${ps.length} jobs. Each job has its own PO number and its own delivery address, below.\nPlease reply to confirm it and the delivery dates.`)}
${blocks}
<p style="margin:18px 0 0;font-size:15px;font-weight:700">All ${ps.length} jobs: ${esc(money(total))}</p>
${paras(signed(s, who.name))}`)
  const subject = `Order for ${ps.length} jobs · ${ps.map((p) => p.id).join(', ')}${needed ? ` · needed ${needed}` : ''}`
  return { to: supplierEmails(s, sup), subject, html }
}
export async function emailBatch(batch: string): Promise<boolean> {
  if (!mailLive()) return false
  const s = useStore.getState()
  const ps = s.pos.filter((p) => p.batch === batch && p.step >= 1 && !/cancel/i.test(p.note))
  if (!ps.length) return false
  const m = batchMail(s, ps)
  const note = (text: string) => useStore.setState((st: any) => { st.pos.forEach((x: any) => { if (x.batch === batch) x.log.push({ date: NOW, who: 'system', text }) }) })
  if (!m.to.length) {
    note(`Not emailed · ${ps[0].supplier} has no email`)
    showPop({ title: 'The order is saved, not emailed', sub: `${ps[0].supplier} has no email in Tile OS. Add it (Suppliers → ${ps[0].supplier}).`, tone: 'warn' })
    return false
  }
  const r = await go({ to: m.to, subject: m.subject, html: m.html }, s)
  if (!r.ok) { note(`The email didn’t go out · ${r.why}`); showPop({ title: 'The order is saved. The email didn’t go out', sub: `${r.why}.`, tone: 'warn' }); return false }
  const who = sender(s)
  useStore.setState((st: any) => {
    st.pos.forEach((x: any) => {
      if (x.batch !== batch || x.step < 1) return
      x.mailed = { at: new Date().toISOString(), to: m.to.join(', '), subject: m.subject, thread: r.id ? [r.id] : [] }
      x.log.push({ date: NOW, time: clockNow(), who: who.me, text: `Emailed to ${m.to.join(', ')} · one order for ${ps.length} jobs` })
    })
  })
  showPop({ title: `One order emailed to ${ps[0].supplier}`, sub: `${ps.length} jobs, each under its address. To ${m.to.join(', ')}.` })
  return true
}
export async function emailPO(poId: string, o: { changed?: boolean; quietOk?: boolean; subject?: string; message?: string; /** (Dec 9, 23:13) the contractor's people, copied */ cc?: string[] } = {}): Promise<boolean> {
  if (!mailLive()) return false
  const s = useStore.getState()
  const p = s.pos.find((x) => x.id === poId)
  if (!p) return false
  const note = (text: string) => useStore.setState((st: any) => { const x = st.pos.find((y: any) => y.id === poId); if (x) x.log.push({ date: NOW, who: 'system', text }) })
  const m = poMail(s, p, o)
  const to = m.to
  if (!to.length) {
    note(`Not emailed · ${p.supplier} has no email`)
    showPop({ title: `${p.id} saved, not emailed`, sub: `${p.supplier} has no email in Tile OS. Add it (Suppliers → ${p.supplier}), then “Email it” on the PO.`, tone: 'warn' })
    return false
  }
  const who = sender(s)
  /* a change goes on the same email as the order (a reply to it) — the store sees one thread for the PO */
  const reply = !!o.changed && !!p.mailed?.thread?.length
  const subject = reply ? reSubject(p.mailed!.subject || m.subject) : m.subject
  const also = clean(o.cc || [])
  const r = await go({ to, subject, html: m.html, attachments: m.attachments, ...(reply ? { thread: p.mailed!.thread } : {}), ...(also.length ? { cc: also } : {}) }, s)
  if (!r.ok) {
    note(`The email didn’t go out · ${r.why}`)
    showPop({ title: `${p.id} saved. The email didn’t go out`, sub: `${r.why}. Try “Email it” on the PO again.`, tone: 'warn' })
    return false
  }
  useStore.setState((st: any) => {
    const x = st.pos.find((y: any) => y.id === poId)
    if (!x) return
    const was = x.mailed
    x.mailed = reply && was ? { ...was, at: new Date().toISOString(), to: to.join(', '), thread: [...(was.thread || []), r.id].filter(Boolean) } : { at: new Date().toISOString(), to: to.join(', '), subject, thread: r.id ? [r.id] : [] }
    const copied = clean([...who.cc, ...also]).filter((x) => !to.includes(x))
    x.log.push({ date: NOW, time: clockNow(), who: who.me, text: `Emailed to ${to.join(', ')}${copied.length ? ` · copied ${copied.join(', ')}` : ''}` })
  })
  if (!o.quietOk) showPop({ title: `${p.id} emailed to ${p.supplier}`, sub: `To ${to.join(', ')}. Replies go to ${who.replyTo[0] || 'you'}.` })
  return true
}
/* ---------------- on the order's own email: a follow-up, the cancel ---------------- */
/** "Re: " once — the subject a reply on a thread carries */
const reSubject = (subject: string) => (/^re:/i.test(subject.trim()) ? subject.trim() : `Re: ${subject.trim()}`)
/** the subject a reply on the PO's email goes out with — the order's own subject, so it lands on that thread */
export function poThreadSubject(s: Store, p: PO) { return reSubject(p.mailed?.subject || poWords(s, p).subject) }
/** cancelling a PO: the words to the store (typed over before it goes) — the lines under them, the same table as the
 *  order's, so the store sees exactly what's off */
export function cancelWords(s: Store, p: PO): { subject: string; message: string } {
  const j = s.jobs[p.jobId]
  const who = sender(s)
  return {
    subject: poThreadSubject(s, p),
    message: `Hi ${p.supplier} team,\n\nPlease cancel our order ${p.id}${p.storeRef ? ` (your order ${p.storeRef})` : ''} for ${siteOf(j) || 'the job'}.\nPlease reply to confirm it’s cancelled.\n\nThank you,\n${who.name}\nCobblestone Tile`,
  }
}
/** following up on a PO they haven't confirmed: the words (typed over before it goes) */
export function followWords(s: Store, p: PO): string {
  const who = sender(s)
  const sent = p.mailed?.at ? new Date(p.mailed.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : p.date || ''
  return `Hi ${p.supplier} team,\n\nFollowing up on our order ${p.id}${sent ? ` from ${sent}` : ''}${p.storeRef ? ` (your order ${p.storeRef})` : ''}.\nCan you please confirm it and the delivery date?\n\nThank you,\n${who.name}\nCobblestone Tile`
}
/** a reply on the PO's own email — the same look as the order (the words, the details, each line with its picture),
 *  on the same thread in their inbox and in ours */
async function poReply(poId: string, message: string, what: 'cancel' | 'follow'): Promise<{ ok: true; to: string[]; threaded: boolean } | { ok: false; why: string }> {
  const s = useStore.getState()
  const p = s.pos.find((x) => x.id === poId)
  if (!p) return { ok: false, why: 'No such PO' }
  const to = supplierEmails(s, p.supplier)
  if (!to.length) return { ok: false, why: `${p.supplier} has no email in Tile OS` }
  const subject = poThreadSubject(s, p)
  const m = poMail(s, p, { subject, message })
  const r = await go({ to, subject, html: m.html, attachments: m.attachments, thread: p.mailed?.thread }, s)
  if (!r.ok) return r
  useStore.setState((st: any) => {
    const x = st.pos.find((y: any) => y.id === poId)
    if (!x) return
    x.mailed = { ...(x.mailed || { subject }), at: new Date().toISOString(), to: to.join(', '), subject: x.mailed?.subject || subject, thread: [...(x.mailed?.thread || []), r.id].filter(Boolean) }
    x.log.push({ date: NOW, time: clockNow(), who: meOf(st.role), text: what === 'cancel' ? `Cancel emailed to ${to.join(', ')}` : `Followed up by email · ${to.join(', ')}` })
  })
  return { ok: true, to, threaded: !!r.threaded }
}
export async function emailCancel(poId: string, words: { subject?: string; message: string }): Promise<boolean> {
  if (!mailLive()) return false
  const p = useStore.getState().pos.find((x) => x.id === poId)
  if (!p) return false
  const r = await poReply(poId, words.message, 'cancel')
  if (!r.ok) { showPop({ title: `${p.id} cancelled. The email didn’t go out`, sub: `${r.why}. Call ${p.supplier}.`, tone: 'warn' }); return false }
  showPop({ title: `${p.id} cancelled`, sub: `${p.supplier} got it on the order’s own email. Replies go to you.` })
  return true
}
/** follow up by email, on the order's own email — the to-do comes back tomorrow if they still don't answer */
export async function emailFollow(poId: string, message: string): Promise<boolean> {
  if (!mailLive()) return false
  const p = useStore.getState().pos.find((x) => x.id === poId)
  if (!p) return false
  const r = await poReply(poId, message, 'follow')
  if (!r.ok) { showPop({ title: 'The follow-up didn’t go out', sub: `${r.why}. Call ${p.supplier}.`, tone: 'warn' }); return false }
  useStore.getState().commit((st) => {
    st.tasks.filter((t) => t.state === 'waiting' && t.action?.kind === 'po:' + poId).forEach((t) => {
      t.followUp = md(TOMORROW)
      t.followUps = (t.followUps || 0) + 1
      ;(t.log ||= []).push({ date: NOW, time: clockNow(), who: meOf(st.role), text: `Followed up by email · back ${md(TOMORROW)}` })
    })
  }, `Followed up with ${p.supplier}`, { tone: 'wait', sub: `On the order’s own email. If they don’t answer, it’s back on your list tomorrow.` })
  return true
}

/* ---------------- an installer's PO to him ---------------- */
/** (Dec 29) his PO's email the way it goes out: sending uses it, and so does the window that shows it first. With his own
 *  page (where he answers) it's a few words and one button; without one the work is in it, and he replies */
export function ipoMail(s: Store, p: Pick<IPO, 'id' | 'jobId' | 'crew' | 'rev' | 'lines' | 'changes'>, link?: string): { subject: string; html: string } {
  const rows = p.lines.map((l) => [l.room ? `${l.room}: ${l.item}` : l.item, l.qty, money(l.amount)])
  const cos = p.changes.filter((c) => c.status !== 'pending').map((c) => [`${c.co} · ${c.text}`, c.qty, money(c.amount)])
  const total = sumOf([...p.lines, ...p.changes.filter((c) => c.status !== 'pending')])
  const site = siteOf(s.jobs[p.jobId]), usual = wordsOf(s.rules, 'ipo'), own = !!s.rules.mailWords?.ipo
  /* a revision says so; no page of his own to answer on: he replies */
  const body = `${usual.body}${p.rev ? `\n\nThis is revision ${p.rev}. It replaces the one before.` : ''}`
  const words = { subject: p.rev ? usual.subject.replace(/\{\s*po number\s*\}/i, `{po number} revision ${p.rev}`) : usual.subject, body: link || own ? body : body.replace('Open it to see the work, room by room. Then tap Accept, or tell us you can’t take it.', 'Please reply to accept it, or tell us what doesn’t work.') }
  return makeMail(s.rules, 'ipo', { 'first name': PEOPLE[p.crew]?.short || '', project: site, amount: money(total), 'po number': p.id, 'my name': sender(s).name }, {
    words,
    /* (Dec 28, 19:19, Jacob: "comes up as a huge list… should be very simple with a nice link") how much and one button: the
       work is on his page. No page for him: the work is in the email */
    inside: link ? mailCard({ top: site, big: money(total), sub: ['Your pay', sizeOf(p.lines)].filter(Boolean).join(' · '), link, button: 'Open your PO' })
      : `<p style="margin:0"><b>Job site:</b> ${esc(site)}</p>
${table(['Work', 'Qty', 'Amount'], [...rows, ...cos], ['Total', money(total)])}`,
  })
}
export async function emailIPO(ipoId: string, o: { quietOk?: boolean; /** his own page, where he answers */ link?: string } = {}): Promise<boolean> {
  if (!mailLive()) return false
  const s = useStore.getState()
  const p = s.ipos.find((x) => x.id === ipoId)
  if (!p) return false
  const j = s.jobs[p.jobId]
  const name = PEOPLE[p.crew]?.name || 'the installer'
  const to = installerEmails(s, p.crew)
  const note = (text: string) => useStore.setState((st: any) => { const x = st.ipos.find((y: any) => y.id === ipoId); if (x) x.log.push({ date: NOW, who: 'system', text }) })
  if (!to.length) {
    note(`Not emailed · ${name} has no email`)
    showPop({ title: `Saved · ${name} wasn’t emailed`, sub: `He has no email in Tile OS. Add it on his page (Installers → ${name}), then “Email it” on his PO.`, tone: 'warn' })
    return false
  }
  const who = sender(s), first = PEOPLE[p.crew]?.short || name.split(' ')[0]
  const m = ipoMail(s, p, o.link)
  const r = await go({ to, subject: m.subject, html: m.html }, s)
  if (!r.ok) {
    note(`The email didn’t go out · ${r.why}`)
    showPop({ title: `Saved. The email to ${first} didn’t go out`, sub: `${r.why}. Try “Email it” on his PO again.`, tone: 'warn' })
    return false
  }
  useStore.setState((st: any) => { const x = st.ipos.find((y: any) => y.id === ipoId); if (x) { x.mailed = { at: new Date().toISOString(), to: to.join(', ') }; x.log.push({ date: NOW, who: who.me, text: `Emailed to ${to.join(', ')}` }) } })
  if (!o.quietOk) showPop({ title: `${p.id} emailed to ${first}`, sub: `To ${to.join(', ')}. Replies go to ${who.replyTo[0] || 'you'}.` })
  return true
}

/** (Dec 26) an email that brings someone to a page of ours: a PO to approve before it goes, a job he's asked about. (Dec 28)
 *  A line of words, the job and how much, one button. The work is on the page */
export const workMail = (s: Store, o: { subject: string; first: string; say: string; link: string; button: string; jobId: string; total: number; sub: string }) => ({
  subject: o.subject,
  html: briefMail({ first: o.first, say: o.say, job: siteOf(s.jobs[o.jobId]), total: money(o.total), sub: o.sub, link: o.link, button: o.button, from: sender(s).name, look: lookOf(s.rules), sign: signed(s, sender(s).name) }),
})
/** (Dec 31) a builder's own page (features/clientlink): what waits for his yes, or only that it's there */
export function pageMail(s: Store, o: { name: string; first: string; link: string; asks: number; one?: string; /** what the one comes to */ sum?: number }): { subject: string; html: string } {
  const what = o.asks === 1 ? `${o.one || 'Something'} needs your OK` : o.asks ? `${o.asks} things need your OK` : 'Your page with Cobblestone'
  return { subject: o.asks ? what : `${o.name} · your page with Cobblestone`, html: briefMail({ first: o.first, say: `${o.asks ? `${what}. ` : ''}Here’s your page: how your projects are going, the videos, and your invoices. It’s always the same link.`, ...(o.asks === 1 && o.sum ? { job: o.one || o.name, total: money(o.sum) } : { job: o.asks ? o.name : 'Your page', total: o.asks ? `${o.asks} to approve` : o.name }), link: o.link, button: 'Open your page', from: sender(s).name, look: lookOf(s.rules), sign: signed(s, sender(s).name) }) }
}
/** (Jan 1) an installer's own page, by email */
export function crewPageMail(s: Store, o: { first: string; say: string; link: string }): { subject: string; html: string } {
  return { subject: 'Your page with Cobblestone', html: briefMail({ first: o.first, say: o.say, job: 'Your page', total: 'Jobs, POs, bills', link: o.link, button: 'Open your page', from: sender(s).name, look: lookOf(s.rules), sign: signed(s, sender(s).name) }) }
}
export async function emailWork(to: string[], m: { subject: string; html: string }): Promise<boolean> {
  const l = clean(to)
  return mailLive() && l.length > 0 && (await go({ to: l, ...m }, useStore.getState())).ok
}

/* ---------------- any short note (the revised tile quantities) ---------------- */
export async function emailText(o: { to: string; subject: string; text: string }): Promise<{ ok: true; from: string } | { ok: false; why: string }> {
  const to = clean(o.to.split(/[,;\s]+/))
  if (!to.length) return { ok: false, why: 'That isn’t an email address' }
  const html = frame(o.text.split(/\n{2,}/).map((para) => `<p>${esc(para).replace(/\n/g, '<br>')}</p>`).join('\n'))
  return go({ to, subject: o.subject, html, text: o.text }, useStore.getState())
}

/* ---------------- (Dec 30) the answer to an email that came in (features/mails) ---------------- */
/** from whoever writes it, by his name; their next answer goes to the mailbox theirs came to, so the conversation stays in one place. On the
 *  same thread, with what it answers under it. No logo on top: it's a word between people */
export async function emailAnswer(o: { id: string; to: string[]; cc: string[]; subject: string; text: string; answer?: { mid: string; refs?: string[] }; /** the mailbox it came in at */ box?: string; under?: { who: string; day: string; words: string }; files?: { path: string; name: string; type?: string }[] }): Promise<{ ok: true; from: string } | { ok: false; why: string }> {
  if (!REAL.mail) return { ok: false, why: 'It goes out once Tile OS is published' }
  const s = useStore.getState(), who = sender(s), to = clean(o.to), cc = clean(o.cc).filter((x) => !to.includes(x))
  if (!to.length) return { ok: false, why: 'There’s no email address for him' }
  if (!who.from) return { ok: false, why: 'No address to send it from. Add one in Settings, Email' }
  const lines = (t: string) => t.trim().split(/\n{2,}/).map((p) => `<p style="margin:0 0 12px">${esc(p).replace(/\n/g, '<br>')}</p>`).join('')
  const sign = signed(s, who.name).trim()
  const html = `<div style="font:15px/1.55 -apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#1f1c16">${lines(o.text || 'Attached.')}<p style="margin:18px 0 0;color:#57534a">${esc(sign).replace(/\n/g, '<br>')}</p>${o.under?.words ? `<div style="margin-top:22px;border-left:3px solid #e0dad0;padding:2px 0 2px 12px;color:#6a665b">On ${esc(o.under.day)}, ${esc(o.under.who)} wrote:<br><br>${esc(o.under.words).replace(/\n/g, '<br>')}</div>` : ''}</div>`
  const at = who.from.match(/<([^>]+)>/)?.[1] || who.from
  const r = await REAL.mail.send({ from: `${who.name} · Cobblestone Tile <${at}>`, to, cc, replyTo: o.box ? [o.box] : who.replyTo, subject: /^\s*re\s*:/i.test(o.subject) ? o.subject : `Re: ${o.subject || 'your email'}`, html, text: `${o.text}\n\n${sign}`, ...(o.answer ? { answer: o.answer } : {}), mark: o.id, ...(o.files?.length ? { kept: o.files } : {}) }).catch(() => ({ ok: false as const, why: 'Couldn’t reach the server' }))
  if (!r.ok) return { ok: false, why: r.why === 'nokey' ? 'Email isn’t set up in Lovable yet (the Resend key)' : r.why }
  return { ok: true, from: at }
}

/* ---------------- our tile quantities, to the tile store (Dec 24) ---------------- */
/** one wall or floor: its room, its name, its tile when it has one, its square feet measured and with the extra for cuts */
export type QtyLine = { room: string; surface: string; tile?: string; sf: number; withExtra: number }
/** the spreadsheet that goes with it: one line a wall or floor, a total at the end — opens in Excel */
export function qtyCsv(job: { name: string; address?: string }, lines: QtyLine[]): string {
  const cell = (v: unknown) => { const t = String(v ?? ''); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t }
  const rows = [['Room', 'Wall or floor', 'Tile', 'SF', 'SF with the extra for cuts'], ...lines.map((l) => [l.room, l.surface, l.tile || '', l.sf, l.withExtra]), ['Total', '', '', lines.reduce((n, l) => n + l.sf, 0), lines.reduce((n, l) => n + l.withExtra, 0)]]
  return '\ufeff' + [[siteOf(job)], [], ...rows].map((r) => r.map(cell).join(',')).join('\r\n')
}
export async function emailQuantities(jobId: string, o: { to: string; message: string; lines: QtyLine[] }): Promise<{ ok: true; from: string } | { ok: false; why: string }> {
  const s = useStore.getState()
  const j = s.jobs[jobId]
  const to = clean(o.to.split(/[,;\s]+/))
  if (!to.length || !j) return { ok: false, why: 'That isn’t an email address' }
  const th = 'text-align:left;padding:8px 10px;border-bottom:1px solid #e0dad0;font-size:13px;color:#6a665b;font-weight:600'
  const td = 'padding:8px 10px;border-bottom:1px solid #ece7df;font-size:14px;vertical-align:top'
  const total = o.lines.reduce((n, l) => n + l.withExtra, 0)
  const table = `<table style="border-collapse:collapse;width:100%;margin:6px 0 14px"><tr><th style="${th}">Room</th><th style="${th}">Wall or floor</th><th style="${th}">Tile</th><th style="${th};text-align:right">SF with the extra for cuts</th></tr>${o.lines.map((l) => `<tr><td style="${td}">${esc(l.room)}</td><td style="${td}">${esc(l.surface)}</td><td style="${td};color:#44413a">${esc(l.tile || '')}</td><td style="${td};text-align:right;white-space:nowrap"><b>${l.withExtra.toLocaleString('en-US')}</b></td></tr>`).join('')}<tr><td style="${td};font-weight:600" colspan="3">Total</td><td style="${td};text-align:right;font-weight:600">${total.toLocaleString('en-US')}</td></tr></table>`
  const words = o.message.split(/\n{2,}/).map((para) => `<p>${esc(para).replace(/\n/g, '<br>')}</p>`)
  /* the table goes after the first lines (the greeting and what it is), before the thanks */
  const html = frame([...words.slice(0, 2), table, ...words.slice(2)].join('\n'))
  const csv = qtyCsv(j, o.lines)
  const bytes = new TextEncoder().encode(csv)
  let bin = ''
  bytes.forEach((b) => { bin += String.fromCharCode(b) })
  const file = `${siteOf(j).replace(/[^\w .-]+/g, '').trim() || 'Job'} tile quantities.csv`
  return go({ to, subject: `${siteOf(j)} · our tile quantities`, html, text: o.message, attachments: [{ filename: file, content: btoa(bin), content_type: 'text/csv' }] }, s)
}

/* ---------------- the crew list: where every crew works that day — to the office, when the site manager sends it ---------------- */
export type CrewLine = { jobId: string; crew: PersonKey; workers: number; note: string }
const NOT_TO = ['estimator', 'takeoff', 'crew', 'client']
/** who gets the crew list: the people picked (Settings → Automations → Crew list) — none picked: everyone on the team
 *  but estimating (the admin, the office, the site manager, materials, the books) */
export function crewMailPeople(s: Pick<Store, 'rules' | 'team'>): PersonKey[] {
  const picked = s.rules.crewMail?.to
  if (picked) return picked
  return s.team.filter((m) => m.status !== 'off' && !NOT_TO.includes(m.role as string) && PEOPLE[m.key as PersonKey]).map((m) => m.key as PersonKey)
}
/** their emails (a person with no email on the team isn't on it — the window says so) */
export const crewMailTo = (s: Pick<Store, 'rules' | 'team'>) => clean([...crewMailPeople(s).map((p) => s.team.find((m) => m.key === p)?.email), ...(s.rules.crewMail?.extra || [])])
/** the email, word for word (lib/crewmail — the same words the server uses for that morning's, by itself) */
export function crewMailWords(s: Store, rows: CrewLine[], day: string): { subject: string; html: string; text: string } {
  return crewMailCompose({ jobs: s.jobs, punch: s.punch, nameOf: (k) => PEOPLE[k as PersonKey]?.name, shortOf: (k) => PEOPLE[k as PersonKey]?.short, faceOf: (k) => faceColors(PEOPLE[k as PersonKey]), by: PEOPLE[meOf(s.role)]?.name || 'the site manager', site: PUBLISHED }, rows, day)
}
/** send it: to everyone it goes to (a test: only to you) */
export async function emailCrewList(rows: CrewLine[], day: string, o: { test?: boolean } = {}): Promise<{ ok: true; to: string[] } | { ok: false; why: string }> {
  const s = useStore.getState()
  const me = s.team.find((m) => m.key === meOf(s.role))
  const to = o.test ? clean([REAL.email, me?.email]) : crewMailTo(s)
  if (!to.length) return { ok: false, why: o.test ? 'There’s no email for you on the team' : 'Nobody to send it to. Pick who gets it in Settings → Automations → Crew list' }
  const m = crewMailWords(s, rows, day)
  const r = await go({ to, subject: o.test ? `Test · ${m.subject}` : m.subject, html: m.html, text: m.text }, s)
  return r.ok ? { ok: true, to } : r
}

/* ---------------- (Dec 9) after a site visit: to the job's people ---------------- */
/** who on a job can get the visit's email: its people with an email — the project's own, then its client's. The ones
 *  for the bills aren't ticked at first */
export function visitPeople(s: Pick<Store, 'jobs' | 'clients'>, jobId: string): { email: string; name: string; role?: string; on: boolean }[] {
  const job = s.jobs[jobId]
  if (!job) return []
  const c = s.clients[job.clientId]
  const billing = (r?: string) => /bill|account|payable|\bap\b|invoice|financ/i.test(r || '')
  const all = [
    ...(job.contacts || []).map((x) => ({ name: x.name, role: x.role, email: x.email })),
    ...(c?.contacts || []).map((x) => ({ name: x.name, role: x.role, email: x.email })),
    ...(c?.email ? [{ name: c.name, role: c.kind, email: c.email }] : []),
  ]
  const seen = new Set<string>()
  return all.flatMap((x) => {
    const e = (x.email || '').trim().toLowerCase()
    if (!EMAIL.test(e) || seen.has(e)) return []
    seen.add(e)
    return [{ email: e, name: (x.name || '').trim() || e, ...(x.role ? { role: x.role } : {}), on: !billing(x.role) }]
  })
}
/** the visit as it goes out: where every room is (the same four words), what it's waiting for */
export function visitSnap(s: Store, jobId: string): VisitSnap | null {
  const job = s.jobs[jobId]
  if (!job) return null
  const word = (k: string) => ROOM_STAGES.find((x) => x.k === k)?.label || 'Not started'
  const rooms = (s.rooms[jobId] || []).filter((r) => r.surfaces.length).map((r) => ({ name: r.name, stage: word(roomStage(r)) }))
  const waiting = s.tasks.filter((t) => t.jobId === jobId && t.state !== 'done' && t.tone === 'bad' && /^Waiting for /i.test(t.title))
    .map((t) => `${t.where ? `${t.where} · ` : ''}${t.title.replace(/^Waiting for /i, '')}`)
  /* (Dec 25, Jacob: "it shows the name and the actual address… which makes it look horrible") the job site once: its
     address (no address: its name) — never the name with the address again under it */
  return { job: siteOf(job), dayLabel: md(TODAY), dayWords: dayLongFull(TODAY), rooms, waiting, by: PEOPLE[meOf(s.role)]?.name }
}
/** (Dec 27) a day's update to the contractor's people: what got done, its photos in the email, the rest a tap away */
export async function mailUpdate(u: { to: string[]; site: string; /** "Mon, Dec 28" */ day: string; today: boolean; words: string; /** small pictures, as data */ pics: string[]; link: string; button: string }): Promise<{ ok: true } | { ok: false; why: string }> {
  const s = useStore.getState()
  const to = clean(u.to)
  if (!to.length) return { ok: false, why: 'No email address' }
  if (!REAL.mail) return { ok: false, why: 'Email isn’t set up in the app yet' }
  const who = sender(s)
  const attachments: Pic[] = u.pics.flatMap((d, i) => { const m = /^data:(image\/[a-z+]+);base64,(.+)$/i.exec(d); return m ? [{ filename: `photo-${i + 1}.jpg`, content: m[2], content_id: `p${i}`, content_type: m[1] }] : [] })
  const cell = (a: Pic) => `<td style="padding:0 8px 8px 0" valign="top"><a href="${esc(u.link)}"><img src="cid:${a.content_id}" width="180" alt="" style="display:block;width:100%;max-width:180px;height:auto;border:0;border-radius:10px"></a></td>`
  const rows = [attachments.slice(0, 3), attachments.slice(3, 6)].filter((r) => r.length)
  const html = frame(`<p style="margin:0 0 2px;font-size:20px;font-weight:700;letter-spacing:-.01em">${esc(u.site)}</p>
<p style="margin:0 0 16px;color:#6f6a60">${u.today ? 'Today’s update' : 'Update'} · ${esc(u.day)}</p>
${u.words ? `<p style="margin:0 0 16px;font-size:17px;line-height:1.5">${esc(u.words)}</p>` : ''}
${rows.length ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 8px">${rows.map((r) => `<tr>${r.map(cell).join('')}</tr>`).join('')}</table>` : ''}
<p style="margin:0 0 20px"><a href="${esc(u.link)}" style="display:inline-block;background:#2650cf;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:10px">${esc(u.button)}</a></p>
<p style="margin:18px 0 0">${esc(who.name)}${who.phone ? `<br><span style="color:#6f6a60">${esc(who.phone)}</span>` : ''}</p>`)
  const text = [u.site, `${u.today ? 'Today’s update' : 'Update'} · ${u.day}`, '', ...(u.words ? [u.words, ''] : []), `${u.button}: ${u.link}`, '', who.name].join('\n')
  const r = await go({ to, subject: `${u.site} · ${u.today ? 'today’s update' : `update for ${u.day}`}`, html, text, attachments }, s)
  return r.ok ? { ok: true } : r
}
/** send it: the link to the visit's page (its videos, where every room is), and the same in the email itself */
export async function mailVisit(jobId: string, to: string[], o: { /** no pop-up: a few sent together say it once */ quiet?: boolean } = {}): Promise<{ ok: true; n: number } | { ok: false; why: string }> {
  const s = useStore.getState()
  const job = s.jobs[jobId]
  const snap = visitSnap(s, jobId)
  if (!job || !snap) return { ok: false, why: 'No such project' }
  const list = clean(to)
  if (!list.length) return { ok: false, why: 'Pick who gets it' }
  if (!REAL.mail || !REAL.visitLink) return { ok: false, why: 'Email isn’t set up in the app yet' }
  const link = await REAL.visitLink(jobId, TODAY, snap)
  if (!link.ok) return link
  const videos = s.files.filter((f) => f.jobId === jobId && f.from === 'Site visit' && isoFromLabel(f.at) === TODAY && isVideoFile(f)).length || (job.visit?.day === TODAY && job.visit.video ? 1 : 0)
  const btn = videos ? (videos === 1 ? 'Watch the video' : `Watch the ${videos} videos`) : 'See the visit'
  const who = sender(s)
  const html = frame(`<p style="margin:0 0 2px;font-size:20px;font-weight:700;letter-spacing:-.01em">Site visit · ${esc(siteOf(job))}</p>
<p style="margin:0 0 18px;color:#6f6a60">${esc(snap.dayWords)}</p>
<p style="margin:0 0 20px"><a href="${esc(link.url)}" style="display:inline-block;background:#2650cf;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:10px">${esc(btn)}</a></p>
${snap.rooms.length ? `<p style="margin:0;font-weight:600">Where every room is</p>${table(['Room', ''], snap.rooms.map((r) => [r.name, r.stage]))}` : ''}
${snap.waiting.length ? `<p style="margin:6px 0 4px;font-weight:600">Waiting for</p><ul style="margin:0 0 6px;padding-left:20px">${snap.waiting.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
<p style="margin:18px 0 0">${esc(who.name)}${who.phone ? `<br><span style="color:#6f6a60">${esc(who.phone)}</span>` : ''}</p>`)
  const text = [`Site visit · ${job.name}`, snap.dayWords, '', `${btn}: ${link.url}`, '', ...(snap.rooms.length ? ['Where every room is:', ...snap.rooms.map((r) => `${r.name}: ${r.stage}`), ''] : []), ...(snap.waiting.length ? ['Waiting for:', ...snap.waiting.map((w) => `- ${w}`), ''] : []), who.name].join('\n')
  const r = await go({ to: list, subject: `Site visit · ${siteOf(job)} · ${md(TODAY)}`, html, text }, s)
  if (!r.ok) return r
  const n = list.length
  useStore.getState().commit((st) => {
    const j = st.jobs[jobId]
    if (j) j.visitSent = { day: TODAY, time: clockNow(), n }
    addHist(st, jobId, { who: meOf(st.role), kind: 'field', title: `Site visit sent to ${n} ${n === 1 ? 'person' : 'people'}`, detail: list.join(', ') })
  }, o.quiet ? undefined : `Sent to ${n} ${n === 1 ? 'person' : 'people'}`, { undo: false, sub: videos ? 'With the link to the video.' : 'The video goes on its page once it’s up.' })
  return { ok: true, n }
}
