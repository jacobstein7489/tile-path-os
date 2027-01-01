/* (Dec 31, 16:57, Jacob: "I want to know if the vendor and the GC's portal is worked out") A builder's own page: what's his and nothing else, his yes to
 * an estimate (into QuickBooks) and to a change order, his not yet. A made-up database and QuickBooks: nothing goes out. node checks/client.mjs */
import { load } from './loadts.mjs'
import { fakeDb } from './fakedb.mjs'
let ok = 0, bad = 0
const is = (w, g, x = true) => { const good = typeof x === 'function' ? x(g) : JSON.stringify(g) === JSON.stringify(x); if (good) ok++; else { bad++; console.log('✗', w, '\n   got ', JSON.stringify(g)?.slice(0, 900), '\n   want', typeof x === 'function' ? '(a rule)' : JSON.stringify(x)) } }
const errs = []; console.error = (...a) => errs.push(a.map(String).join(' '))
Object.assign(process.env, { LIST_LINK_SECRET: 'made-up', SUPABASE_SERVICE_ROLE_KEY: 'made-up', RESEND_API_KEY: 'made-up', QUICKBOOKS_CLIENT_ID: 'made-up', QUICKBOOKS_CLIENT_SECRET: 'made-up' })
const F = fakeDb(); globalThis.__db = F.db
const iso = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(Date.now() + d * 864e5)), lab = (d) => { const x = iso(d); return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+x.slice(5, 7) - 1]} ${+x.slice(8)}` }
/* ---- QuickBooks ---- */
const E = (Id, cust, name, TotalAmt, x = {}) => ({ Id, SyncToken: '3', DocNumber: `18${Id}`, TxnDate: iso(-9), TotalAmt, TxnStatus: 'Pending', EmailStatus: 'EmailSent', CustomerRef: { value: cust, name }, ...x })
const I = (Id, cust, name, TotalAmt, Balance, due, x = {}) => ({ Id, DocNumber: `10${Id}`, TxnDate: iso(-40 - Number(Id)), DueDate: iso(due), TotalAmt, Balance, CustomerRef: { value: cust, name }, ...x })
const books = {
  Estimate: [E('50', '71', 'Acme Builders:12 Sample Road', 42300), E('51', '71', 'Acme Builders:12 Sample Road', 9000, { EmailStatus: 'NotSet' }), E('52', '71', 'Acme Builders:12 Sample Road', 8000, { TxnStatus: 'Accepted' }), E('53', '90', 'Other Builder:9 Elm', 7777), E('54', '72', 'Smith 48 Harbor Lane', 5555)],
  Invoice: [I('1', '70', 'Acme Builders:48 Harbor Lane', 20000, 0, -20), I('2', '70', 'Acme Builders:48 Harbor Lane', 15000, 5000, -3), I('3', '71', 'Acme Builders:12 Sample Road', 8460.5, 8460.5, 12), I('4', '72', 'Smith 48 Harbor Lane', 3333, 3333, 5), I('5', '90', 'Other Builder:9 Elm', 4444, 4444, 5)],
}
let down = false, noIn = false; const posts = [], phones = [], mails = []
globalThis.fetch = async (url, o = {}) => {
  const u = new URL(String(url)), j = (body, status = 200) => ({ ok: status < 400, status, headers: new Headers(), json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new TextEncoder().encode('%PDF-made-up').buffer })
  if (/intuit\.com$/.test(u.hostname)) {
    if (down) return j({ Fault: { Error: [{ code: '3200', Message: 'down' }] } }, 400)
    if (/\/query$/.test(u.pathname)) {
      const q = u.searchParams.get('query'), kind = /FROM (\w+)/.exec(q)[1], many = /CustomerRef IN \(([^)]*)\)/.exec(q), one = /CustomerRef = '(\d+)'/.exec(q)
      if (many && noIn) return j({ Fault: { Error: [{ code: '4000', Message: 'Error parsing query' }] } }, 400)
      const ids = many ? [...many[1].matchAll(/'(\d+)'/g)].map((m) => m[1]) : [one[1]]
      return j({ QueryResponse: { [kind]: books[kind].filter((x) => ids.includes(x.CustomerRef.value)) } })
    }
    const pdf = /\/estimate\/(\d+)\/pdf$/.exec(u.pathname), one = /\/estimate\/(\d+)$/.exec(u.pathname)
    if (pdf) return j({})
    if (one) { const e = books.Estimate.find((x) => x.Id === one[1]); return e ? j({ Estimate: e }) : j({ Fault: { Error: [{ code: '610', Message: 'Object Not Found' }] } }, 400) }
    if (o.method === 'POST' && /\/estimate$/.test(u.pathname)) { const b = JSON.parse(o.body); posts.push(b); const e = books.Estimate.find((x) => x.Id === b.Id); Object.assign(e, b); return j({ Estimate: e }) }
  }
  if (/push\.example/.test(u.hostname)) { phones.push(u.pathname.split('/').pop()); return j({}, 201) }
  if (/domains/.test(u.pathname)) return j({ data: [{ name: 'tiles.example', status: 'verified' }] })
  if (/emails/.test(u.pathname)) { const b = JSON.parse(o.body || '{}'); mails.push({ to: b.to, subject: b.subject, html: b.html }); return j({ id: 'mail-1' }) }
  return j({ data: [] })
}
F.rows.push({ table: 'tileos_quickbooks', id: 'main', realm_id: '9', refresh_token: 'r', access_token: 'a', access_expires: new Date(Date.now() + 36e5).toISOString() })
/* ---- the company ---- */
F.put('team', 'ys', { key: 'ys', first: 'Yanky', role: 'owner', email: 'yanky@tiles.example' })
F.put('clients', 'acme', { id: 'acme', name: 'Acme Builders', contacts: [] }); F.put('clients', 'other', { id: 'other', name: 'Other Builder' }); F.put('clients', 'priv', { id: 'priv', name: 'NJ Private Customer' })
const J = (id, x) => F.put('jobs', id, { id, clientId: 'acme', client: 'Acme Builders', ...x })
J('j1', { name: '48 Harbor Lane', address: '48 Harbor Lane, Toms River, NJ', stage: 'installation', pct: 62, contract: 40000, qb: { contract: '70', upgrades: '72' } })
J('j2', { name: '12 Sample Road', address: '12 Sample Road <b>', stage: 'scheduled', qb: { contract: '71' } })
J('j3', { name: '7 Done Court', address: '', stage: 'complete' }); J('j4', { name: '3 Guess Ave', stage: 'estimating' }); J('j5', { name: '5 Stop St', stage: 'installation', hold: { reason: 'The deposit isn’t in', since: 'Dec 1', by: 'ys' } })
F.put('jobs', 'jx', { id: 'jx', clientId: 'other', name: '9 Elm', stage: 'installation' })
const surf = (name, pct, x = {}) => ({ name, sf: 100, pct, state: pct >= 100 ? 'done' : 'ready', ...x })
F.put('rooms', 'j1', [{ name: 'Powder room', floor: 'Main floor', surfaces: [surf('Floor', 100), surf('Walls', 100)] }, { name: 'Boys bath', surfaces: [surf('Floor', 50), surf('Walls', 0)] }, { name: 'Laundry', surfaces: [surf('Floor', 0)] }, { name: 'Empty', surfaces: [] }])
F.put('diary', 'j1', [
  { id: 'd1', date: lab(-1), day: 'x', who: 'philip', by: 'yakov', shared: { to: ['Moe'], day: iso(-1), time: '4:10 PM' }, note: 'The office’s own note', issues: ['Waiting for the GC to pay'], rooms: [{ room: 'Powder room', items: [{ surface: 'Floor', from: 50, to: 100 }], media: [{ kind: 'video', label: 'v', fileId: 'f1' }] }] },
  { id: 'd2', date: lab(-2), day: 'x', who: 'philip', by: 'yakov', rooms: [{ room: 'Boys bath', items: [{ surface: 'Floor', from: 0, to: 50 }] }] },
  { id: 'd3', date: lab(-5), day: 'x', who: 'philip', by: 'yakov', shared: { to: ['Moe'], day: iso(-5), time: '4:10 PM' }, rooms: [{ room: 'Powder room', items: [{ surface: 'Walls', from: 0, to: 85 }], media: [{ kind: 'photo', label: 'p', fileId: 'f2' }] }] },
])
F.put('prep', 'j2', { targetISO: iso(3) }); F.put('bookings', 'b0', { id: 'b0', jobId: 'j2', crew: 'leo', start: iso(2), end: iso(3), label: '', status: 'pending' }); F.put('bookings', 'b1', { id: 'b1', jobId: 'j2', crew: 'leo', start: iso(6), end: iso(9), label: '' })
const meta = (x = {}) => ({ room: 'Boys bath', surface: 'Walls', label: 'Height', from: '3 ft', to: 'Full height', sfDelta: 40, tileTag: 'T1', tileSF: 40, ipoQty: '', ipoAmount: 0, doTile: false, doIPO: false, by: 'Homeowner', estimate: 2900, ...x })
const CO = (id, x = {}) => F.put('money', id, { id, jobId: 'j1', kind: 'change', title: `CO-00${id.slice(2)} · boys bath walls · height`, amount: 6850, step: -1, state: 'upcoming', due: 'Waiting on GC approval', note: 'Ours', log: [], meta: meta({ sent: true }), ...x })
CO('co1'); CO('co2', { meta: meta(), amount: null }); CO('co3', { step: 0, state: 'todo' }); CO('co4', { jobId: 'jx' })
F.put('money', 'p1', { id: 'p1', jobId: 'j1', kind: 'progress', title: 'Progress bill', amount: 15000, paid: 10000, step: 1, state: 'waiting', ref: '#102', note: 'Call Moe', log: [], qb: { id: '2', link: 'https://connect.intuit.example/pay/2' } })

const C = await load('lib/client.server.ts'), W = await load('lib/clientwords.ts'), V = await load('tileos/lib/clientview.ts'), text = (h) => h.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
/* the link */
const key = C.clientToken({ client: 'acme' }), see = async (t = key, q) => { const r = await C.clientPage(t, q); return { s: r.status, h: await r.text(), r } }
is('his link opens his, and only his: made up or someone else’s code opens nothing', [C.clientOfToken(key)?.client, C.clientOfToken(key.replace('acme', 'other')), C.clientOfToken('g.acme.x'), (await see(key.replace('acme', 'other'))).s], ['acme', null, null, 404])
is('a name that’s a good many people has no page', [(await see(C.clientToken({ client: 'priv' }))).s, await C.clientLook({ client: 'priv' }), ['NJ Private Customer', 'Private customer', 'Client to confirm', 'Homeowners', ''].every(W.isMany), ['Acme Builders', 'Park Place', 'Private Label Homes LLC', 'Cash & Sons Construction'].filter(W.isMany)], [404, null, true, []])
/* what's on it */
const P = await see(), t = text(P.h)
is('his projects: going, starting (the day the crew is booked), on hold; finished ones by name; one that isn’t won yet isn’t there', [/48 Harbor Lane/.test(t), t.includes(`Starts ${lab(6)}`), /5 Stop St On hold/.test(t) && /48 Harbor Lane Toms River, NJ/.test(t), /Completed 1 project/.test(t) && /7 Done Court/.test(t), /3 Guess Ave/.test(t), /9 Elm/.test(t)], [true, true, true, true, false, false])
is('nothing of ours: no %, no contract, no notes, no reason it’s on hold, nobody’s name, nothing that wasn’t sent to him', [/62|%/.test(t), /40,000/.test(t), /own note|Call Moe|Ours/.test(t), /deposit isn|Waiting for the GC/.test(t), /Philip|Yakov|philip/.test(t), /Half of/.test(t)], [false, false, false, false, false, false])
is('the updates he was sent, the newest first, each with its page', [[...P.h.matchAll(/href="\/v\/j1\.(\d{4}-\d\d-\d\d)\.[\w-]{24}">([^<]+)</g)].map((m) => [m[1], m[2]])], [[[iso(-1), 'Watch the video'], [iso(-5), 'See the photos']]])
is('room by room, in words', [/1 done, 1 tiling, 1 not started/.test(t), /Main floor, Powder room Done/.test(t), /Boys bath Tiling/.test(t), /Empty/.test(t)], [true, true, true, false])
is('what waits for his yes: the change that was sent, the estimate that was emailed. Not one being priced, not approved ones, not the homeowner’s', [[...P.h.matchAll(/class="ask" id="a-(\w+-\w+)"/g)].map((m) => m[1]), /5,555|7,777|9,000/.test(t)], [['co-co1', 'est-50'], false])
is('the change: what was planned, what’s asked, how much', /48 Harbor Lane, CO-001 Boys bath walls \$6,850 Was 3 ft Now Full height/.test(t))
is('his invoices: what’s left to pay, late said; paid ones folded; the homeowner’s aren’t there', [/Invoices \$13,460\.50 to pay/.test(t), t.includes(`Invoice 102, was due ${lab(-3)}`), t.includes(`Invoice 103, due ${lab(12)}`), /Paid 1 invoice/.test(t), /3,333|4,444/.test(t)], [true, true, true, true, false])
is('pay: QuickBooks’ own page, where there’s one', [...P.h.matchAll(/href="(https:\/\/connect[^"]+)"/g)].map((m) => m[1]), ['https://connect.intuit.example/pay/2'])
is('what people typed stays words', [/<b>[^<]*<\/a>|Road <b>/.test(P.h), P.h.includes('&lt;b&gt;')], [false, true])
is('the office sees the same page', text(await C.clientLook({ client: 'acme' })), t)
noIn = true; is('a QuickBooks that won’t be asked for all at once: one at a time', text((await see()).h), t); noIn = false
down = true; { const d = text((await see()).h); is('QuickBooks doesn’t answer: the rest of his page is there, and it says so', [/48 Harbor Lane/.test(d), /invoices can’t be shown right now/.test(d), /CO-001/.test(d)], [true, true, true]) } down = false
{ const r = await see(key, { est: '50' }), no = await see(key, { est: '53' }), mine = await see(key, { est: '51' }); is('the estimate on paper: his, sent to him. Someone else’s, or one not sent: no', [r.r.headers.get('content-type'), r.h, no.s, mine.s], ['application/pdf', '%PDF-made-up', 404, 404]) }
/* his yes to a change */
const say = async (f) => { const r = await C.clientAnswer(key, { do: 'yes', k: '', id: '', v: '', by: '', why: '', ...f }); return (r.headers.get('location') || '').split('?')[1] || String(r.status) }
is('a yes needs a name, a not yet a word', [await say({ k: 'co', id: 'co1', v: 'co-co1-685000' }), await say({ do: 'no', k: 'co', id: 'co1', v: 'co-co1-685000' })], ['failed=1', 'failed=1'])
is('the price changed since he opened it: he looks again', [await say({ k: 'co', id: 'co1', v: 'co-co1-600000', by: 'Moe' }), F.get('money', 'co1').said ?? null], ['changed=1', null])
is('someone else’s, one being priced: nothing', [await say({ k: 'co', id: 'co4', v: 'co-co4-685000', by: 'Moe' }), await say({ k: 'co', id: 'co2', v: 'co-co2-0', by: 'Moe' }), F.get('money', 'co4').said ?? null], ['changed=1', 'changed=1', null])
is('not yet, with why: on it, and the office hears', [await say({ do: 'no', k: 'co', id: 'co1', v: 'co-co1-685000', why: 'Too much.  Can we stop at 7 ft?' }), F.get('money', 'co1').said.ok, F.get('money', 'co1').said.why, F.rows.filter((r) => r.collection === 'notices').map((r) => r.data.text)], ['said=no', false, 'Too much. Can we stop at 7 ft?', ['Acme Builders said not yet to CO-001 · 48 Harbor Lane. Too much. Can we stop at 7 ft?']])
is('his page says what he said, and he can still approve it', [/You said not yet: “Too much\. Can we stop at 7 ft\?” We’ll get back to you\./.test(text((await see()).h)), /Approve \$6,850/.test((await see()).h)], [true, true])
is('approved, by name, at that price; once', [await say({ k: 'co', id: 'co1', v: 'co-co1-685000', by: ' Moe  Green ' }), (({ ok, by, amount }) => [ok, by, amount])(F.get('money', 'co1').said), await say({ k: 'co', id: 'co1', v: 'co-co1-685000', by: 'Moe' }), F.rows.filter((r) => r.collection === 'notices').length], ['said=yes', [true, 'Moe Green', 6850], 'said=yes', 2])
is('the office: who, what, how much; by email too, and it opens the change', [F.rows.filter((r) => r.collection === 'notices').at(-1).data.text, F.rows.filter((r) => r.collection === 'notices').at(-1).data.open, mails.at(-1).to, mails.at(-1).subject, /Approved by Moe Green\./.test(mails.at(-1).html)], ['Acme Builders approved CO-001, $6,850 · 48 Harbor Lane. By Moe Green', { t: 'money', id: 'co1' }, ['yanky@tiles.example'], 'Acme Builders approved CO-001, $6,850 · 48 Harbor Lane', true])
is('off his list, and it says thank you', [/id="a-co-co1"/.test((await see()).h), /Approved\. Thank you, we have it\./.test((await see(key, { said: 'yes' })).h)], [false, true])
/* his yes to an estimate */
is('an estimate: not yet is kept on him, QuickBooks isn’t touched', [await say({ do: 'no', k: 'est', id: '50', v: 'est-50-4230000', why: 'Waiting for the owner' }), F.get('clients', 'acme').said['50'].why, posts.length, /You said not yet: “Waiting for the owner”/.test(text((await see()).h))], ['said=no', 'Waiting for the owner', 0, true])
is('someone else’s estimate, or another price: nothing', [await say({ k: 'est', id: '53', v: 'est-53-777700', by: 'Moe' }), await say({ k: 'est', id: '50', v: 'est-50-1', by: 'Moe' }), posts.length], ['changed=1', 'changed=1', 0])
is('approved: accepted in QuickBooks, by whom and when, nothing else on it changes', [await say({ k: 'est', id: '50', v: 'est-50-4230000', by: 'Moe' }), posts], ['said=yes', [{ Id: '50', SyncToken: '3', sparse: true, CustomerRef: { value: '71', name: 'Acme Builders:12 Sample Road' }, TxnStatus: 'Accepted', AcceptedBy: 'Moe', AcceptedDate: iso(0) }]])
is('the office hears it, on its project, and what he said before is gone', [F.rows.filter((r) => r.collection === 'notices').at(-1).data.text, F.rows.filter((r) => r.collection === 'notices').at(-1).data.jobId, F.get('clients', 'acme').said, /id="a-est-50"/.test((await see()).h)], ['Acme Builders approved estimate 1850 · 12 Sample Road. By Moe', 'j2', {}, false])
is('pressed again: once', [await say({ k: 'est', id: '50', v: 'est-50-4230000', by: 'Moe' }), posts.length], ['said=yes', 1])
down = true; is('QuickBooks is down when he approves: he’s told to try again', await say({ k: 'est', id: '50', v: 'est-50-4230000', by: 'Moe' }), 'failed=1'); down = false
/* a private customer's project: its own page, nobody else's on it */
F.put('jobs', 'h1', { id: 'h1', clientId: 'priv', name: '5 Oak Court', address: '5 Oak Court, Lakewood', stage: 'installation', qb: { contract: '95' } }); F.put('jobs', 'h2', { id: 'h2', clientId: 'priv', name: '9 Pine', stage: 'installation' })
books.Estimate.push(E('60', '95', 'Mrs Green 5 Oak Court', 1200)); CO('co9', { jobId: 'h1' })
{ const hk = C.clientToken({ job: 'h1' }), h = text((await see(hk)).h); is('one project of a private customer: only that one', [/5 Oak Court 5 Oak Court, Lakewood/.test(h), /How it’s going Installing/.test(h), /9 Pine|Harbor|private/i.test(h), /CO-009/.test(h) && /Estimate 1860/.test(h)], [true, true, false, true])
  F.put('jobs', 'h3', { id: 'h3', clientId: 'gone', name: '2 Maple', stage: 'installation' }); is('a project whose client isn’t known yet: its own page too; one that isn’t there: none', [(await see(C.clientToken({ job: 'h3' }))).s, (await see(C.clientToken({ job: 'nope' }))).s], [200, 404])
  is('a builder’s project has no page of its own', (await see(C.clientToken({ job: 'j1' }))).s, 404)
  const r = await C.clientAnswer(hk, { do: 'yes', k: 'co', id: 'co9', v: 'co-co9-685000', by: 'Mrs Green', why: '' }); is('she approves her change: by her name', [r.headers.get('location').split('?')[1], F.rows.filter((x) => x.collection === 'notices').at(-1).data.text], ['said=yes', 'Mrs Green approved CO-009, $6,850 · 5 Oak Court'])
  const q = await C.clientAnswer(hk, { do: 'yes', k: 'co', id: 'co1', v: 'co-co1-685000', by: 'Mrs Green', why: '' }); is('someone else’s change: nothing', q.headers.get('location').split('?')[1], 'changed=1') }
/* without QuickBooks: the bills here */
F.rows.splice(F.rows.findIndex((r) => r.table === 'tileos_quickbooks'), 1); { const d = text((await see()).h); is('no QuickBooks: the bills in Tile OS', [/Invoices \$5,000 to pay/.test(d), /Invoice 102/.test(d), /can’t be shown/.test(d)], [true, true, false]) }
is('who a project is for: the builder; a private customer’s: the homeowner; nobody known: the client', [W.whoIs({ client: 'x' }, { name: 'Acme Builders' }), W.whoIs({ client: 'NJ Private Customer', contacts: [{ name: 'Joe', role: 'Installer' }, { name: 'Ivy', role: 'Designer' }, { name: 'Mrs Green', role: 'Homeowner' }] }), W.whoIs({ client: 'Private customer' }), W.whoIs({ client: 'Client to confirm' }, undefined, true)], ['Acme Builders', 'Mrs Green', 'The client', 'the client'])
/* the words with the link, and a day on an update */
is('the words with his link', [W.clientWords({ first: 'Moe', link: 'L', asks: 0 }), W.clientWords({ link: 'L', asks: 1, one: 'CO-004 for 119 Park Place' }), W.clientWords({ first: 'Moe', link: 'L', asks: 2 })].map((x) => /—|undefined|  /.test(x)), [false, false, false])
is('a day on an update is the last one there was', [V.dayOf('Dec 30', '2027-01-02'), V.dayOf('Jan 2', '2027-01-02'), V.dayOf('Jan 3', '2027-01-02'), V.dayOf('soon', '2027-01-02')], ['2026-12-30', '2027-01-02', '2026-01-03', undefined].map((x) => x ?? null))
is('nothing went wrong on the way', errs.filter((e) => !/QuickBooks call failed|builder's (page: QuickBooks|answer failed)/.test(e)), [])
console.log(`${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0)
