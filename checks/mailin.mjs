/* (Dec 30) the emails coming in, the whole way: a made-up Gmail and a made-up Outlook behind a made-up gateway, a made-up database. What
 * lands, on which job, for whom, with what files; what's never kept; what happens when a mailbox stops. node checks/mailin.mjs (APP set) */
import { load } from './loadts.mjs'
let ok = 0, bad = 0
const is = (w, g, x = true) => { const good = typeof x === 'function' ? x(g) : JSON.stringify(g) === JSON.stringify(x); if (good) ok++; else { bad++; console.log('✗', w, '\n   got ', JSON.stringify(g), '\n   want', typeof x === 'function' ? '(a rule)' : JSON.stringify(x)) } }
const Mi = await load('lib/mailin.server.ts'), Mb = await load('lib/mailbox.server.ts'), Mj = await load('lib/mailjob.ts')
const quiet = console.error; console.error = () => undefined
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, T0 = Date.parse('2026-12-30T17:00:00Z')
const b64 = (t) => Buffer.from(t).toString('base64url')

/* ---- the two mail companies */
function world() {
  const w = { calls: [], gmail: {}, outlook: {}, fail: {} }
  /* one of theirs. o: from, to, cc, subject, text, html, atts [{name,type,size,body}], at, mid, refs, unread, labels, headers, bulk */
  w.add = (box, o) => { const list = (w[box.kind][box.secret] ||= { email: box.email, list: [] }).list; const m = { id: `${box.kind[0]}${String(list.length + 1).padStart(3, '0')}abcdef${box.secret}`, mid: `m${Math.random().toString(36).slice(2)}@mail.example`, to: '', cc: '', text: '', atts: [], refs: [], ...o }; m.th = m.th || (m.refs[0] ? list.find((x) => x.mid === m.refs[0])?.th || `t-${m.refs[0]}` : `t-${m.mid}`); list.push(m); return m }
  const hd = (m) => [['From', m.from], ['To', m.to], ...(m.cc ? [['Cc', m.cc]] : []), ['Subject', m.subject], ['Message-ID', `<${m.mid}>`], ...(m.refs.length ? [['References', m.refs.map((r) => `<${r}>`).join(' ')], ['In-Reply-To', `<${m.refs.at(-1)}>`]] : []), ...(m.bulk ? [['List-Unsubscribe', '<https://x.example/u>']] : []), ...(m.ours ? [['X-Tile-OS', m.ours]] : [])].map(([name, value]) => ({ name, value }))
  const J = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } })
  w.fetch = async (url, init = {}) => {
    const u = new URL(url), key = init.headers['X-Connection-Api-Key'], p = decodeURIComponent(u.pathname)
    w.calls.push(p + u.search)
    if (u.host !== 'connector-gateway.lovable.dev' || init.headers.Authorization !== 'Bearer lovable-key') return J({ type: 'nope' }, 400)
    const f = w.fail[key]; if (f) { const r = f(p, u); if (r) return J(...r) }
    let m
    if (p.startsWith('/google_mail/gmail/v1/users/me')) {
      const box = w.gmail[key]; if (!box) return J({ type: 'unknown_connection_api_key' }, 401)
      const at = p.slice('/google_mail/gmail/v1/users/me'.length)
      if (at === '/profile') return J({ emailAddress: box.email })
      if (at === '/messages') {
        const q = u.searchParams.get('q'), a = +(/after:(\d+)/.exec(q)?.[1] || 0) * 1000, b = +(/before:(\d+)/.exec(q)?.[1] || 9e12) * 1000
        const all = box.list.filter((x) => x.at >= a && x.at < b && (!/is:unread/.test(q) || x.unread)).sort((x, y) => y.at - x.at), from = +(u.searchParams.get('pageToken') || 0), n = Math.min(100, +u.searchParams.get('maxResults'))
        return J({ messages: all.slice(from, from + n).map((x) => ({ id: x.id, threadId: x.th })), ...(all.length > from + n ? { nextPageToken: String(from + n) } : {}) })
      }
      if ((m = /^\/messages\/([^/]+)$/.exec(at))) {
        const x = box.list.find((y) => y.id === m[1]), base = { id: x.id, threadId: x.th, internalDate: String(x.at), labelIds: x.unread ? ['UNREAD', 'INBOX'] : ['INBOX'], snippet: (x.text || x.html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').slice(0, 180) }
        if (u.searchParams.get('format') === 'metadata') { const want = u.searchParams.getAll('metadataHeaders').map((h) => h.toLowerCase()); return J({ ...base, payload: { headers: hd(x).filter((h) => want.includes(h.name.toLowerCase())) } }) }
        return J({ ...base, payload: { mimeType: 'multipart/mixed', headers: hd(x), parts: [{ mimeType: 'multipart/alternative', parts: [...(x.text ? [{ mimeType: 'text/plain', body: { data: b64(x.text) } }] : []), ...(x.html ? [{ mimeType: 'text/html', body: { data: b64(x.html) } }] : [])] }, ...x.atts.map((t, i) => ({ mimeType: t.type, filename: t.name, headers: [{ name: 'Content-Disposition', value: t.inline ? 'inline' : 'attachment' }], body: { attachmentId: `att${i}`, size: t.size } }))] } })
      }
      if ((m = /^\/messages\/([^/]+)\/attachments\/att(\d+)$/.exec(at))) {
        const t = box.list.find((y) => y.id === m[1]).atts[+m[2]], json = Buffer.from(JSON.stringify({ size: t.size, data: Buffer.from(t.body).toString('base64url') + (t.pad || '') }))
        if (!w.pieces) return J(JSON.parse(json))
        let i = 0; return new Response(new ReadableStream({ pull(c) { if (t.cut && i > json.length / 2) return c.error(new Error('cut')); if (i >= json.length) return c.close(); const n = w.pieces(i); c.enqueue(new Uint8Array(json.subarray(i, i + n))); i += n } }), { headers: { 'content-type': 'application/json' } })
      }
      return J({}, 404)
    }
    const box = w.outlook[key]; if (!box) return J({ type: 'unknown_connection_api_key' }, 401)
    const at = p.slice('/microsoft_outlook'.length), who = (t) => Mb.peopleIn(t).map((x) => ({ emailAddress: { address: x.email, name: x.name } }))
    if (at === '/me') return box.shy ? J({ error: { code: 'ErrorAccessDenied' } }, 403) : J({ mail: box.email })
    if (at === '/me/mailFolders/sentitems/messages') return J({ value: [{ from: who(box.email)[0] }] })
    if (at.startsWith('/me/mailFolders/')) return J({ id: at.split('/').pop() })
    if (at === '/me/messages') {
      if (box.noHeads && /internetMessageHeaders/.test(u.search)) return J({ error: { code: 'BadRequest' } }, 400)
      const q = u.searchParams.get('$filter'), a = Date.parse(/ge (\S+)/.exec(q)[1]), b = Date.parse(/lt (\S+)/.exec(q)?.[1] || '2099-01-01'), skip = +(u.searchParams.get('$skip') || 0), n = +u.searchParams.get('$top')
      const all = box.list.filter((x) => x.at >= a && x.at < b && (!/isRead eq false/.test(q) || x.unread)).sort((x, y) => y.at - x.at)
      return J({ value: all.slice(skip, skip + n).map((x) => ({ id: x.id, internetMessageId: `<${x.mid}>`, conversationId: x.th, subject: x.subject, from: who(x.from)[0], toRecipients: who(x.to), ccRecipients: who(x.cc), receivedDateTime: new Date(x.at).toISOString(), isDraft: !!x.draft, isRead: !x.unread, parentFolderId: x.folder || 'inbox', bodyPreview: x.text.slice(0, 200), ...(/internetMessageHeaders/.test(u.search) && !x.sent ? { internetMessageHeaders: hd(x) } : {}) })), ...(all.length > skip + n ? { '@odata.nextLink': `https://graph.microsoft.com/v1.0/me/messages?${new URLSearchParams({ $filter: q, $top: n, $select: u.searchParams.get('$select'), $skip: skip + n })}` } : {}) })
    }
    if ((m = /^\/me\/messages\/([^/]+)$/.exec(at))) { const x = box.list.find((y) => y.id === m[1]); return J(x.page ? { uniqueBody: { contentType: 'html', content: x.page }, body: { contentType: 'html', content: x.page } } : { uniqueBody: { contentType: 'text', content: x.text }, body: { contentType: 'text', content: x.whole || x.text } }) }
    if ((m = /^\/me\/messages\/([^/]+)\/attachments$/.exec(at))) return J({ value: box.list.find((y) => y.id === m[1]).atts.map((t, i) => ({ '@odata.type': '#microsoft.graph.fileAttachment', id: `a${i}`, name: t.name, contentType: t.type, size: t.size, isInline: !!t.inline })) })
    if ((m = /^\/me\/messages\/([^/]+)\/attachments\/a(\d+)\/\$value$/.exec(at))) return new Response(box.list.find((y) => y.id === m[1]).atts[+m[2]].body)
    return J({}, 404)
  }
  return w
}
/* ---- the company, and its database */
const jobs = { q: { name: '8140 Quarry Bridge Rd', address: '8140 Quarry Bridge Rd, Sampleton NJ', stage: 'setup', clientId: 'oak', tileStore: 'Riverside Tile' }, l: { name: '617 Lark Ridge', address: '617 Lark Ridge, Sampleton NJ', stage: 'installation', clientId: 'oak' } }
const team = [{ key: 'ys', first: 'Yanky', role: 'owner', email: 'yanky@ourtile.example' }, { key: 'dg', first: 'David', role: 'owner', email: 'david@ourtile.example' }, { key: 'est', first: 'Mo', role: 'estimator' }, { key: 'acc', first: 'Hudy', role: 'accounting' }, { key: 'yakov', first: 'Yakov', role: 'site' }]
function company(w, boxes, o = {}) {
  const db = { notices: new Map(), files: new Map(), hist: {}, store: new Map(), tags: new Set(), states: new Map(), rules: { on: {}, whose: {}, own: [], ...o.rules }, asked: [] }
  let n = 0
  const row = (id, data) => ({ id, data: JSON.parse(JSON.stringify(data)), updated_at: `u${++n}` }), get = (id) => { const r = db.notices.get(id); return r ? { ...r, data: JSON.parse(JSON.stringify(r.data)) } : null }
  const recs = [...Object.entries(jobs).map(([id, data]) => ({ collection: 'jobs', id, data })), { collection: 'clients', id: 'oak', data: { id: 'oak', name: 'Oakline Builders', contacts: [{ name: 'Sam Carver', email: 'sam@oakline.example' }] } }, ...team.map((m) => ({ collection: 'team', id: m.key, data: m })), { collection: 'suppliers', id: 'Riverside Tile', data: { name: 'Riverside Tile', contact: 'Ben Stone', email: 'ben@riversidetile.example', kinds: ['tile'] } }, ...(o.recs || [])]
  const all = () => [...db.notices.values()]
  const io = {
    boxes: () => boxes.map((b) => Mb.openBox({ key: b.key, kind: b.kind, secret: b.secret }, { fetch: w.fetch, token: 'lovable-key' })),
    rules: async () => db.rules, records: async (cs) => recs.filter((r) => cs.includes(r.collection)),
    state: async (k) => db.states.get(k) || null, keep: async (st) => { db.states.set(st.key, JSON.parse(JSON.stringify(st))) },
    gone: async (tags) => new Set(tags.filter((t) => db.tags.has(t))), went: async (tags) => tags.forEach((t) => db.tags.add(t)),
    notice: async (id) => get(id), talk: async (x) => all().filter((r) => r.data.mail && (r.data.mail.th === x.th || x.ids.includes(r.id) || (x.c && r.data.mail.c === x.c))).map((r) => get(r.id)),
    fresh: async (email) => all().filter((r) => r.data.unread && r.data.mail?.box === email && r.data.mail.pid).map((r) => get(r.id)),
    met: async () => Mi.metOf(all().filter((r) => r.data.mail).map((r) => ({ jobId: r.data.jobId, from: r.data.mail.from, name: r.data.mail.name, echo: r.data.mail.echo, out: r.data.mail.out }))),
    line: async (id, data) => { if (db.notices.has(id)) return false; db.notices.set(id, row(id, data)); return true },
    save: async (r, data) => { const cur = db.notices.get(r.id); if (!cur || cur.updated_at !== r.updated_at) return false; db.notices.set(r.id, row(r.id, data)); return true },
    put: async (path, body, type, size) => { if (o.put) await o.put(path); const pieces = !(body instanceof Uint8Array); db.store.set(path, { bytes: pieces ? Buffer.from(await new Response(body).arrayBuffer()) : Buffer.from(body), type, pieces, size }) }, add: async (c, l) => l.forEach((r) => { if (!db.files.has(r.id)) db.files.set(r.id, r.data) }),
    filesOf: async (j) => [...db.files.entries()].filter(([, f]) => f.jobId === j).map(([id, f]) => ({ id, name: f.name, size: f.size })),
    note: async (j, line) => { (db.hist[j] ||= []).unshift(line) }, once: async (t) => { if (db.tags.has(t)) return false; db.tags.add(t); return true }, ask: async (q) => { db.asked.push(q); return o.ask ? o.ask(q) : null },
  }
  return { db, io, mails: () => all().filter((r) => r.data.mail).sort((a, b) => Date.parse(a.data.mail.at) - Date.parse(b.data.mail.at)), run: (now = T0, limit) => Mi.mailInNow(io, now, limit) }
}
const G = { key: 'GOOGLE_MAIL_API_KEY', kind: 'gmail', secret: 'g1', email: 'yanky.our@gmail.com' }, G2 = { key: 'GOOGLE_MAIL_API_KEY_1', kind: 'gmail', secret: 'g2', email: 'books.our@gmail.com' }, O = { key: 'MICROSOFT_OUTLOOK_API_KEY', kind: 'outlook', secret: 'o1', email: 'estimating@ourtile.example' }
const SAM = 'Sam Carver <sam@oakline.example>', BEN = '"Stone, Ben" <ben@riversidetile.example>', ME = 'Yanky <yanky.our@gmail.com>'
const on = new Date(T0 - HOUR).toISOString(), rules = { on: { [G.email]: on, [G2.email]: on, [O.email]: on }, whose: { [G.email]: 'ys', [G2.email]: 'acc', [O.email]: 'est' } }
const PDF = { name: 'Quantities.pdf', type: 'application/pdf', size: 1200, body: '%PDF-1.4 the sheet' }
const see = (r) => [r.data.jobId || '-', r.data.mail.echo ? 'ours' : 'theirs', r.data.mail.body, r.data.unread ? 'new' : 'read'].join('|')

is('which are connected: the second Gmail too, the same one only once', Mb.boxesNow({ GOOGLE_MAIL_API_KEY: 'a', GOOGLE_MAIL_API_KEY_1: 'b', GOOGLE_MAIL_API_KEY_2: 'a', MICROSOFT_OUTLOOK_API_KEY: ' c ' }).map((b) => [b.key, b.kind, b.secret]), [['GOOGLE_MAIL_API_KEY', 'gmail', 'a'], ['GOOGLE_MAIL_API_KEY_1', 'gmail', 'b'], ['MICROSOFT_OUTLOOK_API_KEY', 'outlook', 'c']])
is('an envelope', [Mb.peopleIn('"Stone, Ben" <Ben@Riverside.example>, rose@hill.example; =?UTF-8?B?U2Ft?= <sam@x.example>'), Mb.plainWords('=?utf-8?Q?Tile_sheet_=E2=80=93_Lark?=')], [[{ email: 'ben@riverside.example', name: 'Ben Stone' }, { email: 'rose@hill.example' }, { email: 'sam@x.example', name: 'Sam' }], 'Tile sheet – Lark'])

/* ---- nothing connected, and connected but not switched on */
{ const w = world(), c = company(w, []); is('nothing connected: nothing is asked', [await c.run(), w.calls.length], [{ boxes: 0, on: 0, kept: 0 }, 0]) }
{ const w = world(); w.add(G, { from: SAM, to: ME, subject: '617 Lark Ridge', text: 'hi', at: T0 - 5 * MIN }); const c = company(w, [G]); const r = await c.run(); is('connected, not switched on: only whose it is', [r, w.calls.map((x) => x.split('/').pop()), c.mails().length, c.db.states.get(G.key).email], [{ boxes: 1, on: 0, kept: 0 }, ['profile'], 0, G.email]) }

/* ---- a morning in his Gmail */
{
  const w = world(), c = company(w, [G], { rules, ask: () => 'job' })
  const sheet = w.add(G, { from: BEN, to: ME, subject: 'Quarry Bridge quantities', text: 'Attached is the sheet.\n\nThanks,\nBen Stone\n(732) 555-0101', atts: [PDF, { name: 'image001.png', type: 'image/png', size: 4000, body: 'x', inline: true }], at: T0 - 9 * MIN, unread: true })
  w.add(G, { from: 'Aunt Rose <rose.aunt@gmail.com>', to: ME, subject: 'Sunday dinner', text: 'SECRETWORD are you coming on Sunday?', at: T0 - 8 * MIN, unread: true })
  w.add(G, { from: 'Tile World <news@tileworld.example>', to: ME, subject: 'New for spring', html: '<p>sale</p>', bulk: true, at: T0 - 7 * MIN })
  w.add(G, { from: 'Cobblestone <office@ourtile.example>', to: 'ben@riversidetile.example', subject: 'PO-1041 · 617 Lark Ridge', text: 'A copy of what Tile OS sent', ours: '1', at: T0 - 6 * MIN })
  const ask = w.add(G, { from: SAM, to: ME, cc: 'Partner <partner@gmail.com>', subject: 'Question', text: 'When are you coming?', at: T0 - 5 * MIN, unread: true })
  is('the first turn', await c.run(), { boxes: 1, on: 1, kept: 2 })
  is('two lines: the store’s on its job, Sam’s waiting for one', c.mails().map(see), ['q|theirs|Attached is the sheet.|new', '-|theirs|When are you coming?|new'])
  const n = c.mails()[0]
  is('whose it is, who it’s for, how it was known', [n.data.text, n.data.mail.whose, n.data.mail.how, n.data.mail.store, n.data.mail.box], ['Ben Stone: Quarry Bridge quantities', 'ys', 'said', 'Riverside Tile', G.email])
  is('its sheet is the job’s tile paperwork, and it’s in its history', [[...c.db.files.values()].map((f) => [f.jobId, f.name, f.kind, f.from, f.mail]), c.db.hist.q], [[['q', 'Quantities.pdf', 'paperwork', 'Ben Stone by email', true]], [{ date: 'Dec 30', who: 'system', kind: 'material', title: 'Quantities.pdf · Ben Stone by email' }]])
  is('the file itself', c.db.store.get(n.data.mail.files[0].path)?.bytes.toString(), '%PDF-1.4 the sheet')
  is('his private mail: not a word of it is anywhere', JSON.stringify([[...c.db.notices.values()], [...c.db.files.values()], [...c.db.states.values()], [...c.db.tags], [...c.db.store.keys()]]).match(/SECRETWORD|Sunday|rose\.aunt/), null)
  w.calls.length = 0
  is('a minute later, nothing new: a list, and what’s still unread', [await c.run(T0 + MIN), w.calls.map((x) => x.split('?')[0].split('/').pop())], [{ boxes: 1, on: 1, kept: 0 }, ['messages', 'messages']])
  /* he opened Ben's in Gmail, and answered Sam there */
  sheet.unread = false
  w.add(G, { from: ME, to: 'sam@oakline.example', subject: 'Re: Question', text: 'Tomorrow at 617 Lark Ridge.\n\nOn Wed, Dec 30, 2026 at 11:55 AM Sam Carver <sam@oakline.example> wrote:\n> When are you coming?', refs: [ask.mid], at: T0 + 2 * MIN })
  await c.run(T0 + 3 * MIN)
  is('opened and answered in Gmail: read here. His answer names the job, and the question is on it too', c.mails().map(see), ['q|theirs|Attached is the sheet.|read', 'l|theirs|When are you coming?|read', 'l|ours|Tomorrow at 617 Lark Ridge.|read'])
  is('…one conversation, from him', [new Set(c.mails().slice(1).map((r) => r.data.mail.th)).size, c.mails()[2].data.by, c.mails()[2].data.text], [1, 'ys', 'Yanky: Question'])
  /* Sam answers without saying where */
  w.add(G, { from: SAM, to: ME, subject: 'Re: Question', text: 'Great', refs: [ask.mid, 'x@y.example'], at: T0 + 5 * MIN, unread: true })
  await c.run(T0 + 6 * MIN)
  is('the rest of the conversation goes on that job', [see(c.mails()[3]), c.mails()[3].data.mail.how], ['l|theirs|Great|new', 'thread'])
  is('nothing twice', [c.mails().length, c.db.files.size], [4, 1])
}
/* ---- put on a job by hand, or said it isn't about one */
{
  const w = world(), c = company(w, [G], { rules, ask: () => 'job' }), a = w.add(G, { from: SAM, to: ME, subject: 'Hello', text: 'Call me', at: T0 - 5 * MIN }), b = w.add(G, { from: SAM, to: ME, subject: 'Golf', text: 'Friday?', at: T0 - 4 * MIN })
  await c.run()
  const [A, B] = c.mails()
  c.db.notices.set(A.id, { ...A, data: { ...A.data, jobId: 'q', mail: { ...A.data.mail, how: 'hand' } } }); c.db.notices.set(B.id, { ...B, data: { ...B.data, mail: { ...B.data.mail, out: true } } })
  w.add(G, { from: SAM, to: ME, subject: 'Re: Hello', text: 'Any news? The lark is loud here', refs: [a.mid], at: T0 + MIN }); w.add(G, { from: SAM, to: ME, subject: 'Re: Golf', text: 'Or Sunday', refs: [b.mid], at: T0 + MIN })
  await c.run(T0 + 2 * MIN)
  is('where someone put it, the rest follows; what isn’t about a job stays in Gmail', c.mails().map((r) => [r.data.jobId || '-', r.data.mail.body]), [['q', 'Call me'], ['-', 'Friday?'], ['q', 'Any news? The lark is loud here']])
}
/* ---- a bill, and one email in two of our mailboxes */
{
  const w = world(), c = company(w, [G, G2], { rules }), m = { from: SAM, to: `${ME}, books.our@gmail.com`, subject: 'Payment for 617 Lark Ridge', text: 'The check went out today.', atts: [{ ...PDF, name: 'Check.pdf' }], at: T0 - 5 * MIN, unread: true, mid: 'same@mail.example' }
  w.add(G, m); w.add(G2, m)
  is('one email in two mailboxes: one line', [await c.run(), c.mails().length], [{ boxes: 2, on: 2, kept: 1 }, 1])
  is('a bill: only the books and the owners, on its job, and its paper isn’t in the job’s files', [c.mails()[0].data.kind, [...c.mails()[0].data.for].sort(), c.mails()[0].data.jobId, c.db.files.size, c.mails()[0].data.mail.files.length], ['money', ['acc', 'dg', 'ys'], 'l', 0, 1])
  w.add(G2, { from: 'Books <books.our@gmail.com>', to: SAM, subject: 'Re: Payment for 617 Lark Ridge', text: 'Thank you, we will look out for it', refs: ['same@mail.example'], at: T0 + MIN })
  await c.run(T0 + 2 * MIN)
  is('…and so is what accounting answers', [c.mails()[1].data.kind, [...c.mails()[1].data.for].sort(), c.mails()[1].data.by], ['money', ['acc', 'dg', 'ys'], 'acc'])
}
/* ---- the two weeks before, the newest first, and nobody is told about them */
{
  const w = world(), c = company(w, [G], { rules, ask: () => 'job' })
  for (let i = 0; i < 120; i++) w.add(G, { from: SAM, to: ME, subject: i % 3 ? '617 Lark Ridge' : 'Quarry Bridge', text: `Number ${i}`, atts: i % 10 ? [] : [{ ...PDF, name: `Plan ${i}.pdf` }], at: T0 - 3 * HOUR - i * 3 * HOUR, unread: true })
  w.add(G, { from: SAM, to: ME, subject: '617 Lark Ridge', text: 'Just now', at: T0 - MIN, unread: true })
  await c.run(T0)
  const first = c.mails().map((r) => r.data.mail.body)
  is('what just came is here first, then yesterday’s', [first.at(-1), first.at(-2), c.db.states.get(G.key).back > c.db.states.get(G.key).start], (x) => x[0] === 'Just now' && x[1] === 'Number 0')
  let turns = 1; while (c.db.states.get(G.key).back > c.db.states.get(G.key).start && turns < 40) { await c.run(T0 + turns * MIN); turns++ }
  is('two weeks of them and not a day more, in a few minutes, all read', [c.mails().length, turns <= 8, c.mails().filter((r) => r.data.unread).length], (x) => x[0] > 105 && x[0] <= 113 && x[1] && x[2] === 1)
  is('…their files are there, without filling the history', [c.db.files.size >= 10, Object.keys(c.db.hist).length], [true, 0])
  is('…once', (await c.run(T0 + 60 * MIN)).kept, 0)
}
/* ---- the estimator's Outlook */
{
  const w = world(), c = company(w, [O], { rules, ask: () => 'job' })
  w.add(O, { from: BEN, to: O.email, subject: 'RE: 8140 Quarry Bridge Rd', text: 'Here is the new sheet, 12 boxes more.', whole: 'Here is the new sheet, 12 boxes more.\n\nFrom: Mo\nSent: Monday\nTo: Ben\nSubject: x\n\nold', atts: [PDF], at: T0 - 9 * MIN, unread: true, refs: ['first@ourtile.example'] })
  w.add(O, { from: `Mo <${O.email}>`, to: 'ben@riversidetile.example', subject: 'RE: 8140 Quarry Bridge Rd', text: 'Got it, thank you', at: T0 - 8 * MIN, sent: true, th: 't-first@ourtile.example', atts: [{ ...PDF, name: 'Our quantities.xlsx', type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', size: 77 }] })
  w.add(O, { from: SAM, to: O.email, subject: '617 Lark Ridge', text: 'thrown out', at: T0 - 7 * MIN, folder: 'deleteditems' }); w.add(O, { from: SAM, to: O.email, subject: '617 Lark Ridge', text: 'not sent yet', at: T0 - 6 * MIN, draft: true })
  for (let i = 0; i < 70; i++) w.add(O, { from: `x${i}@shop.example`, to: O.email, subject: 'Offer', text: 'buy', at: T0 - 5 * MIN - i * 1000 })
  await c.run(); await c.run(T0 + MIN); await c.run(T0 + 2 * MIN)
  is('Outlook: the store’s, and his answer in the same conversation (its headers aren’t given). Not what was thrown out, not a draft', c.mails().map(see), ['q|theirs|Here is the new sheet, 12 boxes more.|read', 'q|ours|Got it, thank you|read'])
  is('…one conversation', new Set(c.mails().map((r) => r.data.mail.th)).size, 1)
  is('the store’s sheet is the paperwork, ours is a file', [...c.db.files.values()].map((f) => [f.name, f.kind]), [['Quantities.pdf', 'paperwork'], ['Our quantities.xlsx', 'other']])
  is('the next page of the list goes through the gateway too', w.calls.some((x) => x.startsWith('/microsoft_outlook/me/messages') && /skip/.test(x)))
  const w2 = world(), c2 = company(w2, [O], { rules }); w2.add(O, { from: SAM, to: O.email, subject: '617 Lark Ridge', text: 'hi', at: T0 - MIN }); w2.outlook.o1.noHeads = true
  is('one that doesn’t give its headers with the list', (await c2.run()).kept, 1)
}
/* ---- sent on between us; a stranger who names a job, and then doesn't */
{
  const w = world(), c = company(w, [G], { rules, ask: () => 'job' })
  w.add(G, { from: ME, to: 'yakov@ourtile.example', subject: '617 Lark Ridge, between us', text: 'he is too slow', at: T0 - 9 * MIN })
  w.add(G, { from: ME, to: O.email, subject: 'Fwd: 8140 Quarry Bridge Rd', text: 'For you\n\n---------- Forwarded message ---------\nFrom: Ben Stone <b@x.example>\nDate: Tue\nSubject: x\nTo: me\n\nThe sheet', atts: [PDF], at: T0 - 8 * MIN })
  w.add(G, { from: 'Mike <mike@plumb.example>', to: ME, subject: 'Rough-in at 617 Lark Ridge', text: 'Done', at: T0 - 7 * MIN }); w.add(G, { from: 'Mike <mike@plumb.example>', to: ME, subject: 'Tomorrow', text: 'At 8?', at: T0 - 6 * MIN })
  c.db.rules.own = ['office@ourtile.example']
  await c.run()
  is('a paper sent on between us is on the job, what we say between us isn’t', c.mails().slice(0, 1).map((r) => [r.data.jobId, r.data.mail.us, r.data.mail.body]), [['q', true, 'For you\n\nFrom Ben Stone:\nThe sheet']])
  await c.run(T0 + MIN)
  is('someone who wrote about a job once is known from then on', c.mails().slice(1).map((r) => [r.data.jobId, r.data.mail.body, r.data.mail.how]), (x) => x.length >= 1 && x[0][0] === 'l')
}
/* ---- it stops: said once, in plain words, and it goes on by itself after */
{
  const w = world(), c = company(w, [G], { rules }); w.add(G, { from: SAM, to: ME, subject: '617 Lark Ridge', text: 'one', at: T0 - 5 * MIN })
  await c.run(); w.fail.g1 = () => [{ type: 'credential_refresh_token_expired' }, 401]
  await c.run(T0 + MIN); await c.run(T0 + 2 * MIN)
  const off = [...c.db.notices.values()].filter((r) => /^mailoff/.test(r.id))
  is('its sign-in ran out: the owners are told once', [off.map((r) => [r.data.text, r.data.for]), c.db.states.get(G.key).err], [[['Email: yanky.our@gmail.com isn’t coming in. Its sign-in ran out. Connect it again in Lovable', ['ys', 'dg']]], 'Its sign-in ran out. Connect it again in Lovable'])
  is('Settings says so', await Mi.boxesStatus(c.io), [{ key: G.key, kind: 'gmail', word: 'Gmail', kept: 1, email: G.email, ok: false, why: 'Its sign-in ran out. Connect it again in Lovable' }].map((x) => ({ key: x.key, kind: x.kind, word: x.word, kept: x.kept, email: x.email, ok: x.ok, why: x.why })))
  w.add(G, { from: SAM, to: ME, subject: '617 Lark Ridge', text: 'two', at: T0 + 30 * MIN }); delete w.fail.g1
  await c.run(T0 + 5 * HOUR)
  is('connected again: what came meanwhile is here', [c.mails().map((r) => r.data.mail.body), c.db.states.get(G.key).err], [['one', 'two'], undefined])
  w.fail.g1 = () => [{ error: { status: 'PERMISSION_DENIED', message: 'Request had insufficient authentication scopes.' } }, 403]
  is('it may not read: said so', (await Mi.boxesStatus(c.io))[0].why, (t) => /^It isn’t allowed to read email/.test(t))
}
/* ---- one email that can't be read never stops the others; no time left: the rest next time */
{
  const w = world(), c = company(w, [G], { rules, ask: () => 'job' }), x = w.add(G, { from: SAM, to: ME, subject: '617 Lark Ridge', text: 'broken', at: T0 - 5 * MIN }); w.add(G, { from: SAM, to: ME, subject: '617 Lark Ridge', text: 'fine', at: T0 - 4 * MIN })
  w.fail.g1 = (p, u) => (p.endsWith(x.id) && u.searchParams.get('format') === 'full' ? [{}, 500] : null)
  for (let i = 0; i < 8; i++) await c.run(T0 + i * MIN)
  is('the others are here, and it’s left after a few times', [c.mails().map((r) => r.data.mail.body), c.db.states.get(G.key).stuck], [['fine'], {}])
  const w2 = world(), c2 = company(w2, [G], { rules }); for (let i = 0; i < 5; i++) w2.add(G, { from: SAM, to: ME, subject: '617 Lark Ridge', text: `n${i}`, at: T0 - (9 - i) * MIN })
  await c2.run(T0, -1); const none = c2.mails().length; await c2.run(T0 + MIN)
  is('no time left: nothing lost', [none, c2.mails().length], [0, 5])
  c2.db.rules.on[G.email] = undefined; w2.add(G, { from: SAM, to: ME, subject: '617 Lark Ridge', text: 'while it’s off', at: T0 + 2 * MIN }); await c2.run(T0 + 3 * MIN); const off = c2.mails().length
  c2.db.rules.on[G.email] = new Date(T0 + 9 * MIN).toISOString(); await c2.run(T0 + 10 * MIN)
  is('switched off: nothing comes in. On again: it’s all gone through again, and nothing doubles', [off, c2.mails().length], [5, 6])
}
console.error = quiet
/* ---- big files: in pieces, and never one that stops the server again and again */
{ const big = (n, seed) => { const b = Buffer.alloc(n); for (let i = 0; i < n; i++) b[i] = (i * 31 + seed + (i >> 9)) & 255; return b }, one = big(5_000_001, 3), two = big(4_300_002, 9)
  const w = world(); w.pieces = (i) => [1, 7, 4096, 65_537, 3, 200_001][(i + 5) % 6]
  w.add(G, { from: SAM, to: ME, subject: '617 Lark Ridge plans', text: 'Here', at: T0 - 5 * MIN, atts: [{ name: 'Plans A.pdf', type: 'application/pdf', size: one.length, body: one, pad: '=' }, { name: 'Plans B.pdf', type: 'application/pdf', size: two.length, body: two }, PDF] })
  const c = company(w, [G], { rules }); await c.run(); const f = c.mails()[0].data.mail.files, st = f.map((x) => c.db.store.get(x.path))
  is('a big file: in pieces, and every byte of it is right', [st.map((x) => x.pieces), st[0].bytes.equals(one), st[1].bytes.equals(two), st[2].bytes.toString()], [[true, true, false], true, true, PDF.body]) }
{ /* it broke half way: the file isn't there half, and it goes on the next minute from the one that's missing */
  const w = world(); w.pieces = () => 50_000; const b = Buffer.alloc(4_500_000, 7), t = { name: 'Plans.pdf', type: 'application/pdf', size: b.length, body: b, cut: true }
  w.add(G, { from: SAM, to: ME, subject: '617 Lark Ridge plans', text: 'Here', at: T0 - 5 * MIN, atts: [PDF, t] }); const c = company(w, [G], { rules }); await c.run(); const first = [c.mails().length, c.db.store.size]; t.cut = false; const calls = w.calls.length; await c.run(T0 + MIN)
  is('it broke half way: nothing half is kept, and it goes on from there', [first, c.mails().length, c.mails()[0].data.mail.files.map((f) => f.name), w.calls.slice(calls).filter((x) => /attachments/.test(x)).length], [[0, 1], 1, ['Quantities.pdf', 'Plans.pdf'], 1]) }
{ /* one that stops the server every time (its memory): the email comes in, that file is named, and the rest goes on */
  const w = world(); const b = Buffer.alloc(6_000_000, 1); w.add(G, { from: SAM, to: ME, subject: '617 Lark Ridge', text: 'Here it is', at: T0 - 5 * MIN, atts: [{ name: 'Huge.pdf', type: 'application/pdf', size: b.length, body: b }] })
  let died = 0; const c = company(w, [G], { rules, put: async () => { died++; throw new Error('Worker exceeded memory limit') } }); await c.run(); await c.run(T0 + MIN); const none = c.mails().length; await c.run(T0 + 2 * MIN)
  is('a file that stops the server: tried twice, then the email comes in without it', [died, none, c.mails().map((r) => [r.data.mail.body, r.data.mail.big, r.data.mail.files])], [2, 0, [['Here it is', ['Huge.pdf'], null]]].map((x) => x)) }
/* ---- Outlook the way it can answer too */
{ const w = world(); w.add(O, { from: SAM, to: O.email, subject: '617 Lark Ridge', text: 'x', page: '<html><body><p>The tile is <b>12 x 24</b>.</p><p>Friday works.</p></body></html>', at: T0 - 5 * MIN }); const c = company(w, [O], { rules }); await c.run()
  is('Outlook gives a web page: its words', c.mails()[0].data.mail.body.replace(/\s+/g, ' '), 'The tile is 12 x 24. Friday works.') }
{ const w = world(); w.add(O, { from: SAM, to: O.email, subject: '617 Lark Ridge', text: 'Hi', at: T0 - 5 * MIN }); w.outlook[O.secret].shy = true; const c = company(w, [O], { rules }); await c.run()
  is('Outlook won’t say whose it is: it’s on the last one he sent', [c.db.states.get(O.key).email, c.mails().length], [O.email, 1]) }
console.log(`${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0)
