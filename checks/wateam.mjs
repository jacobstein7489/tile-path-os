/* (Dec 30, 8:11, Jacob: "people are used to communicate from WhatsApp, including Yakov and David") What's written on a job, to our own
 * people's WhatsApp, and their answers back on the job. A made-up database and a made-up Telnyx: nothing goes out. node checks/wateam.mjs */
import { load } from './loadts.mjs'
import { fakeDb } from './fakedb.mjs'
let ok = 0, bad = 0
const is = (w, g, x = true) => { const good = typeof x === 'function' ? x(g) : JSON.stringify(g) === JSON.stringify(x); if (good) ok++; else { bad++; console.log('✗', w, '\n   got ', JSON.stringify(g), '\n   want', typeof x === 'function' ? '(a rule)' : JSON.stringify(x)) } }
const quiet = console.error; console.error = () => undefined
process.env.LIST_LINK_SECRET = 'made-up'; process.env.TELNYX_API_KEY = 'k'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'made-up'
const OFFICE = '+17325550100', YAKOV = '7325550111', DAVID = '7325550122', SAM = '7325550177'
const ago = (m) => new Date(Date.now() - m * 60_000).toISOString()

/* ---- it calls him by name */
const Du = await load('lib/chatdue.ts'); is('it calls him by name, or only talks about him', ['Yakov, can you go?', 'Hi Yakov: look', 'yakov - the tile is in', 'Ask him @Yakov', 'Yakov is late again', 'I told Yakov, he knows', 'Yakovs, x', ''].map((t) => Du.calls(t, 'Yakov')), [true, true, true, true, false, false, false, false])
/* ---- what he swiped */
const J = await load('lib/wajob.ts'), D = { jobs: { a: { id: 'a', name: '4 Sample Rd', stage: 'installation' }, b: { id: 'b', name: '9 Quarry Rd', stage: 'installation' } }, clients: {}, team: [] }, m = (id, min, body, o = {}) => ({ id, ...(o.jobId ? { jobId: o.jobId } : {}), wa: { from: '+1' + YAKOV, at: ago(min), body, type: 'text', ...(o.wa || {}) } })
const talk = [m('1', 200, 'x', { jobId: 'a', wa: { echo: true, sid: 's-1', fid: 'wamid.A' } }), m('2', 3, 'y', { jobId: 'b', wa: { echo: true, sid: 's-2', fid: 'wamid.B' } })], g = (x) => { const r = J.guessTalk(D, x, talk); return [r.job, r.how] }
is('he swiped it: that one’s job, whichever name it comes by, and not the one we talked about last', [g(m('3', 1, 'Tomorrow at 8', { wa: { re: 'wamid.A' } })), g(m('3', 1, 'Tomorrow at 8', { wa: { re: 's-1' } })), g(m('3', 1, 'Tomorrow at 8'))], [['a', 'reply'], ['a', 'reply'], ['b', 'near']])
is('…a photo too; one that names another job is that one’s', [g(m('3', 1, '', { wa: { re: 'wamid.A', type: 'image', media: [{ type: 'image/jpeg' }] } })), g(m('3', 1, 'At 9 Quarry Rd it’s done', { wa: { re: 'wamid.A' } }))], [['a', 'reply'], ['b', 'said']])

/* ---- the whole way */
const F = fakeDb(); globalThis.__db = F.db
const out = []; let no = '', n = 0
globalThis.fetch = async (url, o = {}) => { const body = o.body ? JSON.parse(o.body) : undefined; let j = { data: [] }, status = 200; if (/phone_numbers/.test(url)) j = { data: [{ phone_number: OFFICE, coexistence_state: 'active', messaging_profile_id: 'p1' }] }; if (/messages\/whatsapp$/.test(url)) { const kind = body.whatsapp_message.type; if (no && (no === 'all' || no === kind)) { status = 400; j = { errors: [{ code: '1', detail: 'No' }] } } else { out.push(body); j = { data: { id: `sid-${++n}` } } } } return { ok: status < 300, status, json: async () => j, text: async () => JSON.stringify(j), headers: new Headers() } }
const T = await load('lib/wateam.server.ts'), C = await load('lib/chat.server.ts'), W = await load('lib/whatsapp.server.ts')
F.put('jobs', 'a', { id: 'a', name: '4 Sample Rd', stage: 'installation', pm: 'ys', site: 'yakov' }); F.put('jobs', 'b', { id: 'b', name: '9 Quarry Rd', stage: 'installation', pm: 'ys', site: 'yakov' })
F.put('team', 'ys', { key: 'ys', first: 'Yanky', role: 'owner', phone: '(732) 555-0133' }); F.put('team', 'yakov', { key: 'yakov', first: 'Yakov', role: 'site', phone: `(732) 555-0111` }); F.put('team', 'dg', { key: 'dg', first: 'David', role: 'owner', more: [{ kind: 'phone', value: '+1 732-555-0122' }] }); F.put('team', 'leo', { key: 'leo', first: 'Leo', role: 'crew', phone: '7325550144' })
const say = (id, who, text, min = 1, o = {}) => F.put('chat', id, { id, jobId: 'a', who, text, at: ago(min), ...o }), rule = (on) => F.put('rules', 'k:waTeam', on)
const hi = (id, phone, body, min, o = {}) => F.put('notices', id, { id, text: body, unread: true, ...(o.jobId ? { jobId: o.jobId } : {}), ...(o.for ? { for: o.for } : {}), wa: { from: '+1' + phone, to: OFFICE, body, type: 'text', at: ago(min), ...(o.wa || {}) } }, { at: ago(min) })
const words = (x) => { const w = x.whatsapp_message; return w.type === 'text' ? w.text.body : w.type === 'interactive' ? `${w.interactive.body.text} [${w.interactive.action.parameters.display_text}]` : `(approved: ${w.template.name})` }
const run = async () => { const at = out.length, r = await T.waTeamNow(); return [r.sent, out.slice(at).map((x) => [x.to.replace('+1', ''), words(x)])] }
/* (Dec 30, 20:51) WhatsApp goes by hand (lib/wahand): nobody gets it there, whoever was switched on before. Then another number, connected on purpose */
rule({ yakov: true }); say('msg0', 'ys', 'Are you there?'); is('by hand: switched on before or not, nothing goes', await run(), [0, []]); F.rows.splice(F.rows.findIndex((r) => r.collection === 'chat' && r.id === 'msg0'), 1); rule({})
/* (Dec 31) connected to answer, and nothing Meta has to approve (the way it is): he wrote today, he gets it; more than a day ago, his phone rings instead */
F.put('rules', 'k:waSoft', true)
rule({ yakov: true }); say('msg0b', 'ys', 'Are you there?'); is('nothing to approve: more than a day since he wrote, nothing goes and nothing waits', [(await (await load('lib/wateam.server.ts', 'first')).waTeamNow()).sent, out.length, F.get('waQueue', YAKOV) ?? null], [0, 0, null])
F.rows.splice(F.rows.findIndex((r) => r.collection === 'chat' && r.id === 'msg0b'), 1); for (let i = F.rows.length - 1; i >= 0; i--) if (F.rows[i].table === 'tileos_push_sent') F.rows.splice(i, 1); rule({})
F.put('rules', 'k:waForms', true)

say('msg1', 'ys', 'The tile is in. Can you start tomorrow?', 6); is('nobody switched on: nothing goes', await run(), [0, []])
rule({ yakov: true, dg: true }); hi('wa.y0', YAKOV, 'Good morning', 90)
is('switched on: it comes to his WhatsApp, with the job and whose it is. Not to David: it isn’t his', await run(), [1, [[YAKOV, '*4 Sample Rd · Yanky*\nThe tile is in. Can you start tomorrow?']]])
is('…its line: on the job, for him, the message it is', (() => { const x = F.get('notices', `wa.t.msg1.${YAKOV}`); return [x.jobId, x.unread, x.wa.team, x.wa.msg, x.wa.by, x.wa.echo, x.wa.body, x.wa.sid] })(), ['a', false, 'yakov', 'msg1', 'ys', true, 'The tile is in. Can you start tomorrow?', 'sid-1'])
is('…once, and his phone isn’t told again', [await run(), F.tags().includes('chat:msg1:yakov')], [[0, []], true])
say('msg2', 'ys', 'At 8', 5); is('the same one goes on about the same job: only the words', await run(), [1, [[YAKOV, 'At 8']]])
say('msg3', 'ys', 'David, can you look at this?', 1, { media: [{ kind: 'video', id: 'f1' }] }); hi('wa.d0', DAVID, 'Hi', 30)
{ const r = await run(); is('David is called by name: he gets it too, with the video on a button', [r[0], r[1].sort()], [2, [[YAKOV, 'David, can you look at this? [See the video]'], [DAVID, '*4 Sample Rd · Yanky*\nDavid, can you look at this? [See the video]']]]) }
say('msg4', 'ys', 'To Sam', 1, { to: [{ p: SAM, name: 'Sam', as: 'gc' }] }); say('msg5', 'yakov', 'I’ll be there'); say('msg6', 'ys', 'Old', 45); say('msg7', 'ys', 'x', 1, { deleted: true })
is('never what went to the contractor, his own, an old one, one that was taken back', await run(), [0, []])
F.put('seen', 'a|yakov', { n: 9 }); say('msg8', 'ys', 'He’s in Tile OS right now', 0.5); is('he has the chat open: he sees it there', (await run())[1].filter((x) => x[0] === YAKOV), []); F.rows.splice(F.rows.findIndex((r) => r.collection === 'seen'), 1); F.rows.filter((r) => r.id === 'msg8').forEach((r) => F.rows.splice(F.rows.indexOf(r), 1))

/* ---- he answers on WhatsApp: it's on the job, and it goes on to whoever is in it */
const ev = async (id, phone, body) => { const code = W.hookCode(); return (await W.takeWhatsApp(new Request(`https://x.example/api/whatsapp?k=${code}`, { method: 'POST', body: JSON.stringify({ data: { event_type: 'message.received', occurred_at: ago(0.4), payload: { id, direction: 'inbound', type: 'WHATSAPP', from: { phone_number: '+1' + phone }, to: [{ phone_number: OFFICE }], body } } }) }))).status }
const rep = (sid, status, fid) => W.takeWhatsApp(new Request(`https://x.example/api/whatsapp?k=${W.hookCode()}`, { method: 'POST', body: JSON.stringify({ data: { event_type: 'message.finalized', occurred_at: ago(0), payload: { id: sid, direction: 'outbound', to: [{ status }], ...(fid ? { body: { foreign_id: fid } } : {}) } } }) }))
await rep('sid-1', 'delivered', 'wamid.HBgLONE=='); is('WhatsApp’s own name for ours is kept with how far it got', (() => { const w = F.get('notices', `wa.t.msg1.${YAKOV}`).wa; return [w.state, w.fid] })(), ['delivered', 'wamid.HBgLONE=='])
hi('wa.y1', YAKOV, 'At 9 Quarry Rd the floor is wet', 3, { jobId: 'b' })
is('he swipes the first one and answers', [await ev('m-1', YAKOV, { type: 'text', text: { body: 'Yes, tomorrow at 8' }, context: { from: OFFICE, id: 'wamid.HBgLONE==' } }), F.get('notices', 'wa.m-1').jobId, F.get('notices', 'wa.m-1').wa.how, F.get('notices', 'wa.m-1').wa.re], [200, 'a', 'reply', 'wamid.HBgLONE=='])
F.rows.find((r) => r.id === 'wa.m-1').data.wa.at = ago(0.5); say('msg9', 'dg', 'Good', 3); rule({ yakov: true, dg: true, ys: true }); hi('wa.s0', '7325550133', 'x', 10)
{ const r = await run(), to = (p) => r[1].filter((x) => x[0] === p).map((x) => x[1]); is('his answer goes on to the others on the job, on theirs, with his name', [to(DAVID), to('7325550133').slice(-2)], [['*4 Sample Rd · Yakov*\nI’ll be there', 'Yes, tomorrow at 8'], ['*4 Sample Rd · Yakov*\nI’ll be there', 'Yes, tomorrow at 8']]); is('…and not what was said before David was in it', r[1].filter((x) => x[0] === DAVID && /tile is in|At 8$/.test(x[1])), []); is('…and their phones aren’t told twice', ['chat:wa.m-1:dg', 'n:dg:wa.m-1'].map((t) => F.tags().includes(t)), [true, true]) }
/* a photo from him: David sees it on a page */
F.put('notices', 'wa.abc-12', { id: 'wa.abc-12', jobId: 'a', text: 'A photo', wa: { from: '+1' + YAKOV, body: 'The west wall', type: 'image', at: ago(0.5), media: [{ type: 'image/jpeg' }], files: [{ i: 0, path: 'wa/abc/0.jpg', type: 'image/jpeg' }] } })
{ const at = out.length; await run(); const x = out.slice(at).find((y) => y.to === '+1' + DAVID), url = x.whatsapp_message.interactive.action.parameters.url; is('a photo he sent: a button that opens it', [words(x), /\/v\/m\.a\.wa-abc-12\./.test(url)], ['The west wall [See the photo]', true])
  const p = C.chatOfToken(url.split('/v/')[1]), res = await C.chatPage(p), html = await res.text(); is('…its page: the job, his name, the words, the photo', [res.status, /4 Sample Rd/.test(html), /From Yakov/.test(html), /The west wall/.test(html), /wa\/abc\/0\.jpg\?token=1/.test(html)], [200, true, true, true, true])
  F.get('notices', 'wa.abc-12').for = ['ys']; is('…one only a few may see has no page', (await C.chatPage(p)).status, 404); delete F.get('notices', 'wa.abc-12').for }
/* what isn't for anyone else */
hi('wa.x1', YAKOV, 'About a bill', 1, { jobId: 'a', for: ['ys'] }); hi('wa.x2', SAM, 'From the contractor', 1, { jobId: 'a' }); hi('wa.x3', YAKOV, '👍', 1, { jobId: 'a', wa: { type: 'reaction' } }); hi('wa.x4', '7325550144', 'From an installer', 1, { jobId: 'a' }); hi('wa.x5', YAKOV, 'No job yet', 1)
is('never a private one, the contractor’s, the installer’s, a thumbs up, one with no job', await run(), [0, []])

/* ---- more than a day since he wrote */
F.rows.filter((r) => r.collection === 'notices' && r.data.wa?.from === '+1' + YAKOV && !r.data.wa.echo).forEach((r) => { r.data.wa.at = ago(26 * 60) })
say('msg10', 'ys', 'The grout came', 1); say('msg11', 'ys', 'And the saddles', 0.9); rule({ yakov: true })
{ const r = await run(); is('more than a day: one “please answer”, and both wait for him', [r[0], r[1].length, r[1][0][0], /^\(approved: /.test(r[1][0][1]), F.get('waQueue', YAKOV).items.map((x) => x.text), F.get('notices', `wa.t.msg10.${YAKOV}`).wa.waiting], [2, 1, YAKOV, true, ['*4 Sample Rd · Yanky*\nThe grout came', '*4 Sample Rd · Yanky*\nAnd the saddles'], true]) }
{ const at = out.length; await ev('m-2', YAKOV, { type: 'text', text: { body: 'Here' } }); is('he answers: both go, and their lines are still on the job', [out.slice(at).map(words), ['msg10', 'msg11'].map((id) => { const x = F.get('notices', `wa.t.${id}.${YAKOV}`); return [x.jobId, x.wa.team, x.wa.msg, !!x.wa.waiting, !!x.wa.sid] }), F.get('waQueue', YAKOV)], [['*4 Sample Rd · Yanky*\nThe grout came', '*4 Sample Rd · Yanky*\nAnd the saddles'], [['a', 'yakov', 'msg10', false, true], ['a', 'yakov', 'msg11', false, true]], undefined]) }
/* ---- WhatsApp doesn't take it: his phone rings the usual way */
no = 'all'; say('msg12', 'ys', 'Still there?'); is('it can’t go: nothing is marked, so his phone rings', [await run(), F.tags().includes('chat:msg12:yakov')], [[0, []], false]); no = ''
is('…and it goes the next minute', (await run())[0], 1)
no = 'all'; say('msg13', 'ys', 'Anyone?'); let asks = 0; const net = globalThis.fetch; globalThis.fetch = (u, o) => { if (/messages\/whatsapp$/.test(u)) asks++; return net(u, o) }; await run(); await run(); await run(); await run(); is('a number that’s locked is tried twice, not all day', asks, 2); no = ''
/* he swiped one, and the report never said what WhatsApp calls it: Telnyx is asked */
F.rows.filter((r) => r.collection === 'notices' && r.data.wa?.echo).forEach((r) => { delete r.data.wa.fid; r.data.wa.at = ago(200) }); hi('wa.y9', YAKOV, 'At 9 Quarry Rd', 2, { jobId: 'b' })
globalThis.fetch = (u, o) => (/\/messages\/sid-1$/.test(u) ? Promise.resolve({ ok: true, status: 200, json: async () => ({ data: { id: 'sid-1', body: { foreign_id: 'wamid.LATEONE' } } }), text: async () => '', headers: new Headers() }) : net(u, o))
await ev('m-9', YAKOV, { type: 'text', text: { body: 'It fits' }, context: { id: 'wamid.LATEONE' } }); is('he swiped one we don’t know by that name: it’s asked, and it’s on that job', [F.get('notices', 'wa.m-9').jobId, F.get('notices', 'wa.m-9').wa.how], ['a', 'reply'])
console.error = quiet; console.log(`${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0)
