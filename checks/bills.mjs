/* (Dec 31, 16:57, Jacob: "I want them to check off items, which the items is going to be essentially their PO. Yaakov is going to see it, review it… then it
 * moves to Hodi to approve") An installer's bill from his own page: what's left on his POs, all of a line or part of it, sent, changed, looked over,
 * the next one. A made-up database, phones and email: nothing goes out. node checks/bills.mjs */
import { load } from './loadts.mjs'
import { fakeDb } from './fakedb.mjs'
let ok = 0, bad = 0
const is = (w, g, x = true) => { const good = typeof x === 'function' ? x(g) : JSON.stringify(g) === JSON.stringify(x); if (good) ok++; else { bad++; console.log('✗', w, '\n   got ', JSON.stringify(g), '\n   want', typeof x === 'function' ? '(a rule)' : JSON.stringify(x)) } }
const said = []; console.error = (...a) => said.push(a.map(String).join(' '))
process.env.LIST_LINK_SECRET = 'made-up'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'made-up'; process.env.RESEND_API_KEY = 'made-up'
const F = fakeDb(); globalThis.__db = F.db
const phones = [], mails = []
globalThis.fetch = async (url, o = {}) => {
  const u = String(url)
  if (/push\.example/.test(u)) { phones.push(u.split('/').pop()); return { ok: true, status: 201, json: async () => ({}), text: async () => '' } }
  if (/resend\.com\/domains/.test(u)) return { ok: true, status: 200, json: async () => ({ data: [{ name: 'tiles.example', status: 'verified' }] }), text: async () => '' }
  if (/resend\.com\/emails/.test(u)) { const b = JSON.parse(o.body || '{}'); mails.push({ to: b.to, subject: b.subject, html: b.html }); return { ok: true, status: 200, json: async () => ({ id: 'mail-1' }), text: async () => '' } }
  return { ok: true, status: 200, json: async () => ({ data: [] }), text: async () => '' }
}
const b64 = (b) => Buffer.from(b).toString('base64url')
const phone = async (person, name) => { const k = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']); F.rows.push({ table: 'tileos_push', endpoint: `https://push.example/${name}`, p256dh: b64(await crypto.subtle.exportKey('raw', k.publicKey)), auth: b64(crypto.getRandomValues(new Uint8Array(16))), person, tz: 'America/New_York', user_id: 'u-' + person }) }
await phone('ys', 'yanky-iphone'); await phone('yakov', 'yakov-iphone'); await phone('accounting', 'hudy-iphone')
F.put('jobs', 'j1', { id: 'j1', name: '48 Harbor Lane' }); F.put('jobs', 'j2', { id: 'j2', name: '12 Sample Road' })
F.put('team', 'ys', { key: 'ys', first: 'Yanky', role: 'owner', email: 'yanky@tiles.example' }); F.put('team', 'yakov', { key: 'yakov', first: 'Yakov', role: 'site', email: 'yakov@tiles.example' }); F.put('team', 'accounting', { key: 'accounting', first: 'Hudy', role: 'accounting', email: 'hudy@tiles.example' }); F.put('team', 'philip', { key: 'philip', first: 'Philip', role: 'crew' })
const C = await load('lib/crewbill.ts'), B = await load('lib/bill.server.ts'), O = await load('lib/po.server.ts')
const L = (item, n, unit, rate, x = {}) => ({ item, qty: n ? `${n} ${unit}`.trim() : '', ...(n ? { n } : {}), ...(rate ? { rate } : {}), amount: x.amount ?? Math.round(n * rate * 100) / 100, ...x })
const po1 = [L('Floor tile install', 186, 'SF', 3.75, { room: 'Kitchen' }), L('Wall tile install', 100, 'SF', 3.25, { room: 'Powder room' }), L('Niche', 1, '', 50, { room: 'Powder room' }), L('Demo', 0, '', 0, { amount: 333.33, room: 'Powder room' }), L('Metal edges', 0, '', 0, { amount: 0, free: true, room: 'Powder room' })]
const po2 = [L('Floor tile install', 50, 'SF', 4)]
F.put('ipos', 'PO-1', { id: 'PO-1', jobId: 'j1', crew: 'philip', status: 'Accepted', date: 'Dec 20', lines: po1, changes: [{ co: 'CO-1', status: 'accepted', text: 'Bench', qty: '1', amount: 150 }], log: [] })
F.put('ipos', 'PO-2', { id: 'PO-2', jobId: 'j2', crew: 'philip', status: 'Sent', date: 'Dec 30', lines: po2, changes: [], log: [] })
F.put('ipos', 'PO-3', { id: 'PO-3', jobId: 'j2', crew: 'leo', status: 'Accepted', date: 'Dec 30', lines: po2, changes: [], log: [] })

/* the week */
is('the Monday of a day, a Sunday too, and how the week is said', [C.mondayOf('2026-12-31'), C.mondayOf('2026-12-28'), C.mondayOf('2027-01-03'), C.weekSaid('2026-12-28'), C.weekSaid('2026-12-21')], ['2026-12-28', '2026-12-28', '2026-12-28', 'Dec 28 to Jan 2', 'Dec 21 to 26'])
/* what's left */
const row = F.get('ipos', 'PO-1'), left = C.leftOf(row, []), id = (item) => left.find((l) => l.item === item).id
is('what he can bill: every paid line, what was added since too; metals with no pay aren’t', left.map((l) => l.item), ['Floor tile install', 'Wall tile install', 'Niche', 'Demo', 'Bench'])
is('a line keeps its own name when another is put over it', C.linesOfPo({ ...row, lines: [L('Prep', 10, 'SF', 1), ...po1] }).find((l) => l.item === 'Niche').key, left.find((l) => l.item === 'Niche').key)
is('two of the same are two', new Set(C.linesOfPo({ ...row, lines: [po1[0], po1[0]] }).map((l) => l.key)).size, 3)
is('part of it: how much × his price; all that’s left: what’s left to the cent', [C.payOf(left[0], 100), C.payOf(left[0], 186), C.payOf(left[3], 50), C.payOf(left[3], 100)], [375, 697.5, 166.67, 333.33])

/* his page */
const tok = B.billToken('philip'), text = async (r) => await r.text(), get = (q) => B.billsPage(tok, q).then(text)
is('somebody else’s link, or a changed one: nothing', [(await B.billsPage(tok.replace('philip', 'leo'))).status, (await B.billsPage('b.philip.aaaaaaaaaaaaaaaaaaaaaaaa')).status], [404, 404])
const p0 = await get()
is('his page: his lines on the PO he accepted, the one he didn’t says so, nobody else’s', [(p0.match(/name="on"/g) || []).length, /Accept this PO first/.test(p0), /12 Sample Road/.test(p0), /Send my bill/.test(p0), /\$1,555\.83 left to bill/.test(p0)], [5, true, true, true, true])
is('his accepted PO has the way to it', /href="\/p\/b\.philip\./.test(await text(await O.poPage(O.poToken('PO-1', 'philip')))), true)
is('and one he didn’t accept doesn’t', /b\.philip\./.test(await text(await O.poPage(O.poToken('PO-2', 'philip')))), false)
const v = (h) => /name="v" value="(\w+)"/.exec(h)[1], form = (h, x) => ({ v: v(h), on: [], much: {}, xw: [''], xa: [''], xj: ['j1'], note: '', ...x }), to = (r) => decodeURIComponent(r.headers.get('location')).replace(tok, '…')
is('nothing checked: asked to', to(await B.billsAnswer(tok, form(p0, {}))), '/p/…?none=1'); is('and nothing is kept', F.rows.filter((r) => r.collection === 'bills').length, 0)

/* sent */
is('sent', to(await B.billsAnswer(tok, form(p0, { on: [id('Floor tile install'), id('Niche')], much: { [id('Floor tile install')]: '100' }, xw: ['Fixed the subfloor', ''], xa: ['$80', ''], xj: ['j1', 'j1'], note: 'Rest on Monday' }))), '/p/…')
const bills = () => F.rows.filter((r) => r.collection === 'bills').map((r) => r.data), b1 = bills()[0]
is('kept: this week’s, its lines at his PO’s prices, and the extra', [bills().length, b1.crew, b1.state, b1.week === C.mondayOf(new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })), b1.lines.map((l) => [l.item, l.n ?? l.pct ?? null, l.amount, !!l.extra]), C.billAsked(b1), b1.note], [1, 'philip', 'sent', true, [['Floor tile install', 100, 375, false], ['Niche', 1, 50, false], ['Fixed the subfloor', null, 80, true]], 505, 'Rest on Monday'])
is('Yakov hears it, on his phone and by email; nobody else', [phones, mails.map((m) => m.to), /Philip sent his bill, \$505/.test(mails[0]?.subject || '')], [['yakov-iphone'], [['yakov@tiles.example']], true])
const n = F.rows.filter((r) => r.collection === 'notices').map((r) => r.data).pop(); is('it’s in the Inbox and opens the bill', [n.text, n.open], ['Philip sent his bill, $505 · 48 Harbor Lane. Rest on Monday', { t: 'crewbill', id: b1.id }])
const p1 = await get(); is('his page now: it’s in, who looks at it next, and he can change it', [/Your bill is in/.test(p1), /Yakov looks it over next/.test(p1), /Change my bill/.test(p1), /name="on"/.test(p1)], [true, true, true, false])

/* changed before anyone looked */
const p2 = await get({ edit: true }); is('changing it: what he checked is checked, how much too, and the extra is there', [(p2.match(/name="on"[^>]* checked/g) || []).length, /value="100"/.test(p2), /Fixed the subfloor/.test(p2)], [2, true, true])
await B.billsAnswer(tok, form(p2, { on: [id('Floor tile install')], much: { [id('Floor tile install')]: '' } })); is('sent again: the same bill, all of the floor now', [bills().length, bills()[0].id === b1.id, bills()[0].lines.map((l) => [l.item, l.n, l.amount]), bills()[0].log.length], [1, true, [['Floor tile install', 186, 697.5]], 2])
is('more than there is: only what’s left', C.lineFor(left[0], 900).n, 186)

/* looked over: one line for less, one not approved */
const put = (x) => F.put('bills', b1.id, { ...bills()[0], ...x })
put({ state: 'checked', checked: { by: 'yakov', at: new Date().toISOString() }, lines: [{ ...bills()[0].lines[0], now: 375, nowN: 100, say: 'The island isn’t done' }, { id: id('Niche'), po: 'PO-1', jobId: 'j1', item: 'Niche', of: 1, n: 1, rate: 50, amount: 50, no: true, say: 'No grout yet' }] })
const now = C.leftOf(F.get('ipos', 'PO-1'), bills()), of = (item) => now.find((l) => l.item === item)
is('what wasn’t approved is his to bill again: 86 SF of the floor, and the niche', [[of('Floor tile install').n, of('Floor tile install').amount], of('Niche').amount, C.billSum(bills()[0])], [[86, 322.5], 50, 375])
const p3 = await get(); is('his page: a new bill, what’s left of the floor, and the last one with why', [/86 left of 186 SF/.test(p3), /The island isn’t done/.test(p3), /Not approved: No grout yet/.test(p3), /Checked/.test(p3)], [true, true, true, true])
await B.billsAnswer(tok, form(p3, { on: now.filter((l) => l.amount > 0).map((l) => l.id) }))
is('the next one in the same week is its own', bills().map((b) => b.id), [b1.id, `${b1.id}.2`]); is('all of it now adds up to the PO, to the cent', Math.round(bills().reduce((k, b) => k + C.billSum(b), 0) * 100) / 100, 1555.83)
is('and there’s nothing left to bill', C.leftOf(F.get('ipos', 'PO-1'), bills()).every((l) => l.amount === 0), true)

/* sent back, or the PO changed since he opened it */
const last = bills()[1]; F.put('bills', last.id, { ...last, state: 'back', back: { by: 'yakov', at: new Date().toISOString(), say: 'The demo isn’t done' } })
const p4 = await get(); is('sent back: it says why, and what he checked is still checked', [/The office sent your bill back/.test(p4), /The demo isn’t done/.test(p4), (p4.match(/name="on"[^>]* checked/g) || []).length], [true, true, 5])
const old = v(p4); F.put('ipos', 'PO-1', { ...F.get('ipos', 'PO-1'), lines: [...po1.slice(0, 3), { ...po1[3], amount: 200 }, po1[4]] })
is('his PO was changed since: he’s shown it again, and nothing is sent', [to(await B.billsAnswer(tok, { ...form(p4, { on: [id('Demo')] }), v: old })), bills()[1].state], ['/p/…?changed=1&edit=1', 'back'])
is('nothing failed', said, [])
console.log(`${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0)
