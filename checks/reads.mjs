/* (Dec 31, 8:03, Jacob: "The point is that everything goes to one number… the system should do things on their own") Tile OS reads the office's number, and
 * whatever is sent goes from his own WhatsApp: a message that comes in is kept and put on its job, what he wrote on his phone too, each thing once, and
 * nothing at all goes out from here. A made-up database and a made-up Telnyx. node checks/reads.mjs */
import { load } from './loadts.mjs'
import { fakeDb } from './fakedb.mjs'
let ok = 0, bad = 0
const is = (w, g, x = true) => { const good = typeof x === 'function' ? x(g) : JSON.stringify(g) === JSON.stringify(x); if (good) ok++; else { bad++; console.log('✗', w, '\n   got ', JSON.stringify(g), '\n   want', typeof x === 'function' ? '(a rule)' : JSON.stringify(x)) } }
process.env.LIST_LINK_SECRET = 'made-up'; process.env.TELNYX_API_KEY = 'k'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'made-up'
const F = fakeDb(); globalThis.__db = F.db; const out = []
globalThis.fetch = async (u, o = {}) => { out.push(`${o.method || 'GET'} ${u}`); return { ok: true, status: 200, headers: new Headers(), json: async () => ({ data: [] }), text: async () => '' } }
const OFFICE = '+17325550100', SAM = '+17325550177'
F.put('jobs', 'a', { id: 'a', name: '4 Sample Rd', stage: 'installation', contacts: [{ name: 'Sam', phone: SAM }] })
const W = await load('lib/whatsapp.server.ts'), H = await load('lib/wahand.ts')
const post = async (type, id, from, to, body) => (await W.takeWhatsApp(new Request(`https://x.example/api/whatsapp?k=${W.hookCode()}`, { method: 'POST', body: JSON.stringify({ data: { event_type: type, occurred_at: new Date().toISOString(), payload: { id, type: 'WHATSAPP', from: { phone_number: from }, to: [{ phone_number: to }], body } } }) }))).status
const text = (t) => ({ type: 'text', text: { body: t } }), line = (id) => { const n = F.get('notices', 'wa.' + id); return n && [n.jobId, n.unread, !!n.wa.echo, n.wa.body] }
is('by hand, and it’s read: he writes, and it’s in the Inbox and on his job', [await post('message.received', 'in-1', SAM, OFFICE, text('Can they come Monday?')), line('in-1')], [200, ['a', true, false, 'Can they come Monday?']])
is('answered on the office’s phone: that’s on the job too, and nobody’s phone rings for it', [await post('message.echo', 'ec-1', OFFICE, SAM, text('Monday at 8')), line('ec-1')], [200, ['a', false, true, 'Monday at 8']])
is('nothing went out, not to him and not to Meta', out, [])
is('someone not from Telnyx: not let in', (await W.takeWhatsApp(new Request('https://x.example/api/whatsapp?k=wrong', { method: 'POST', body: '{}' }))).status, 401)
/* ---- what he sent with a press here comes back from WhatsApp */
is('the same words: that’s the one; changed a little right before he sent it too', [H.sameSent('Monday at 8, thank you', 'Monday  at 8, thank you\n', 30), H.sameSent('We start on Monday at 8 in the morning', 'We start on Monday at 9 in the morning', 4), H.sameSent('4 Sample Rd: Look at this', '4 Sample Rd: Look at this\n\nSee the video: https://x.example/v/m.a.1.x', 2)], [true, true, true])
is('something else, or the same words another week: not', [H.sameSent('Ok', 'Ok thanks', 1), H.sameSent('Monday at 8', 'Tuesday is better for us', 1), H.sameSent('We start on Monday at 8 in the morning', 'We start on Monday at 9 in the morning', 40), H.sameSent('Ok', 'Ok', 4000), H.sameSent('Ok', 'Ok', -30), H.sameSent('', '', 1)], [false, false, false, false, false, false])
const at = (m) => new Date(Date.UTC(2026, 11, 31, 13, m)).toISOString(), mine = (id, m, body, by = 'ys', jobId) => ({ id: 'wa.out.' + id, ...(jobId ? { jobId } : {}), wa: { from: SAM, to: '', body, at: at(m), echo: true, by } }), back = (id, m, body) => ({ id: 'wa.' + id, wa: { from: SAM, to: OFFICE, body, at: at(m), echo: true } }), his = (id, m, body) => ({ id: 'wa.' + id, wa: { from: SAM, to: OFFICE, body, at: at(m) } })
const see = (l) => H.onceEach(l).map((n) => [n.id, n.jobId || '', n.wa.by || '', n.wa.body])
is('each thing once: WhatsApp’s time and his last words, whose it was, and the job', see([his('1', 0, 'Can they come Monday?'), mine('a', 2, 'Yes, on Monday at 8 in the morning', 'ys', 'a'), back('2', 3, 'Yes, on Monday at 9 in the morning')]), [['wa.1', '', '', 'Can they come Monday?'], ['wa.2', 'a', 'ys', 'Yes, on Monday at 9 in the morning']])
is('the same words twice: twice, each with its own', see([mine('a', 1, 'Ok'), mine('b', 9, 'Ok', 'yakov'), back('2', 1, 'Ok'), back('3', 9, 'Ok')]), [['wa.2', '', 'ys', 'Ok'], ['wa.3', '', 'yakov', 'Ok']])
is('he opened it and didn’t send it, or the number isn’t read: it stays as it is', see([mine('a', 1, 'We’ll be there'), his('1', 5, 'Hello?')]), [['wa.out.a', '', 'ys', 'We’ll be there'], ['wa.1', '', '', 'Hello?']])
console.log(`${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0)
