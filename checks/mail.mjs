/* (Dec 30) emails: which come in, whose they are, which job, what they say. No mailbox. node checks/mail.mjs (APP set). Everybody and
 * every job in here is made up */
import { load } from './loadts.mjs'
let ok = 0, bad = 0
const is = (w, g, x = true) => { const good = typeof x === 'function' ? x(g) : JSON.stringify(g) === JSON.stringify(x); if (good) ok++; else { bad++; console.log('✗', w, '\n   got ', JSON.stringify(g), '\n   want', typeof x === 'function' ? '(a rule)' : JSON.stringify(x)) } }
const M = await load('lib/mailjob.ts')
const D = {
  jobs: {
    q: { id: 'q', name: '8140 Quarry Bridge Rd', address: '8140 Quarry Bridge Rd, Sampleton NJ', stage: 'setup', clientId: 'oak', tileStore: 'Riverside Tile', contacts: [{ name: 'Rose Hill', role: 'Designer', email: 'rose@hilldesign.example' }] },
    l: { id: 'l', name: '617 Lark Ridge', address: '617 Lark Ridge, Sampleton NJ', stage: 'installation', clientId: 'oak', crew: 'leo' },
    f: { id: 'f', name: '12 Fennel Row', address: '12 Fennel Row, Mockville NJ', stage: 'proposal', clientId: 'elm' },
    old: { id: 'old', name: '5 Closed Ct', address: '5 Closed Ct', stage: 'complete', clientId: 'elm' },
  },
  clients: {
    oak: { id: 'oak', name: 'Oakline Builders', email: 'office@oakline.example', contacts: [{ name: 'Sam Carver', email: 'sam@oakline.example' }, { name: 'Dana Field', email: 'dana.field@gmail.com' }] },
    elm: { id: 'elm', name: 'Elm Homes', email: 'hello@elmhomes.example', contacts: [] },
  },
  team: [{ key: 'ys', first: 'Yanky', role: 'owner', email: 'yanky@ourtile.example' }, { key: 'est', first: 'Mo', role: 'estimator', email: 'estimating@ourtile.example' }, { key: 'acc', first: 'Hudy', role: 'accounting', more: [{ kind: 'email', value: 'books.ourtile@gmail.com' }] }, { key: 'leo', first: 'Leo', role: 'crew', email: 'leo.sets.tile@gmail.com' }, { key: 'gc', first: 'GC', role: 'client', clientId: 'elm', email: 'super@elmhomes.example' }],
  designers: [{ id: 'd1', name: 'Hill Design', contact: 'Rose Hill', email: 'rose@hilldesign.example', clients: ['oak'] }],
  suppliers: [{ name: 'Riverside Tile', contact: 'Ben Stone', email: 'ben@riversidetile.example', kinds: ['tile'] }, { name: 'Anchor Supply', email: 'orders@anchorsupply.example', kinds: ['setting'] }],
  pos: [{ id: 'PO-1041', jobId: 'l', supplier: 'Anchor Supply' }, { id: 'PO-1050', jobId: 'q', supplier: 'Riverside Tile' }],
  own: ['office@ourtile.example', 'yanky.private@gmail.com'],
}
const p = (email, name) => ({ email, ...(name ? { name } : {}) })
const me = p('yanky@ourtile.example', 'Yanky'), h = (from, subject, o = {}) => ({ from, to: [me], cc: [], subject, ...o })
const say = (v) => (v.keep ? [v.guess.job || (v.guess.among.length ? `? ${v.guess.among.join(' ')}` : '?'), v.guess.how || '', v.echo ? 'ours' : '', v.us ? 'us' : ''].filter(Boolean).join(' ') : `no: ${v.why}`)

/* ---- who an address is */
const who = (e) => { const w = M.whoMail(D, e); return [w.as, w.name || '', w.key || '', w.store || '', w.jobs.join(' '), w.exact ? 'exact' : ''].join('|') }
is('a job’s own person', who('rose@hilldesign.example'), 'client|Rose Hill|||q|exact')
is('a client’s contact: all of the client’s open jobs', who('Sam@Oakline.example'), 'client|Sam Carver|||q l|exact')
is('…with a private address', who('dana.field@gmail.com'), 'client|Dana Field|||q l|exact')
is('someone new at that company', who('new.super@oakline.example'), 'client||||q l|')
is('a stranger with a gmail isn’t with whoever else has one', who('somebody.else@gmail.com'), '|||||')
is('a tile store: the jobs its tile is for', who('ben@riversidetile.example'), 'store|Ben Stone||Riverside Tile|q|exact')
is('another supplier: not a tile store', who('orders@anchorsupply.example'), 'store|Anchor Supply|||l|exact')
is('one of ours', who('estimating@ourtile.example'), 'ours|Mo|est|||exact')
is('…from an address the emails go out from, or a mailbox of ours', [who('office@ourtile.example'), who('yanky.private@gmail.com'), who('someone.new@ourtile.example')], ['ours|||||exact', 'ours|||||exact', 'ours|||||'])
is('an installer', who('leo.sets.tile@gmail.com'), 'crew|Leo|leo||l|exact')
is('a client’s own login', who('super@elmhomes.example'), 'client||||f|exact')
is('names', [M.cleanName('"Carver, Sam"'), M.cleanName('Sam Carver'), M.cleanName('sam@oakline.example'), M.cleanName("'Rose Hill'"), M.cleanName('Oakline Builders, LLC')], ['Sam Carver', 'Sam Carver', '', 'Rose Hill', 'Oakline Builders, LLC'])

/* ---- does it come in, and which job */
const dec = (x, o) => say(M.decideMail(D, x, o))
const sam = p('sam@oakline.example', 'Sam Carver'), ben = p('ben@riversidetile.example', 'Ben Stone')
is('he names the job', dec(h(sam, 'Quarry Bridge, master bath')), 'q said')
is('…in the words', dec(h(sam, 'Tomorrow'), { words: 'Is your crew coming to 617 Lark tomorrow?' }), 'l said')
is('…by a file’s name', dec(h(ben, 'Your order'), { names: ['8140 Quarry Bridge quantities.pdf'] }), 'q said')
is('two jobs and he doesn’t say: it waits, with both', dec(h(sam, 'Question'), { words: 'When are you coming?' }), '? q l')
is('only on one job: that one', dec(h(p('rose@hilldesign.example'), 'Layout'), { words: 'Here is the layout' }), 'q only')
is('the store, an order’s number', dec(h(p('orders@anchorsupply.example'), 'Order received PO# 1041')), 'l said')
is('an estimate’s job counts too', dec(h(p('hello@elmhomes.example'), 'Revised plans')), 'f only')
is('a client with no open job: still here', M.decideMail({ ...D, jobs: { old: D.jobs.old } }, h(p('hello@elmhomes.example'), 'Can you price a bathroom?')).keep)
is('a stranger who names a job outright', dec(h(p('mike.plumber@gmail.com', 'Mike'), 'Rough-in at 617 Lark Ridge')), 'l said')
is('…by its street alone, or a word that’s in a job’s name: not ours to keep', [dec(h(p('aunt@gmail.com'), 'We heard a lark on the ridge')), dec(h(p('x@y.example'), 'Closed on Friday')), dec(h(p('x@y.example'), 'Lunch?'), { words: 'fennel soup, 12 people' })], ['no: stranger', 'no: stranger', 'no: stranger'])
is('a job that’s over isn’t looked for', dec(h(p('x@y.example'), '5 Closed Ct')), 'no: stranger')
is('a newsletter', [dec(h(p('news@tileworld.example'), 'New for spring', { machine: true })), dec(h(p('noreply@bank.example'), 'Your statement'))], ['no: machine', 'no: machine'])
is('…from our store: no. Its order for a job: yes', [dec(h(p('marketing@riversidetile.example'), 'Spring sale', { machine: true })), dec(h(p('noreply@riversidetile.example'), 'Your order for 8140 Quarry Bridge Rd is on its way', { machine: true }))], ['no: machine', 'q said'])
is('…a real person there whose email has an unsubscribe line. A store is on more jobs than we know: it waits', dec(h(ben, 'Your quote', { machine: true })), '? q')
is('one word of a job’s name, from someone we know: that job', [dec(h(ben, 'Quantities for Lark')), dec(h(ben, 'Order'), { names: ['fennel_qty.pdf'] }), dec(h(p('x@y.example'), 'Quantities for Lark'))], ['l said', 'f said', 'no: stranger'])
is('…not a word that’s in every email', dec(h(ben, 'Bridge the gap, new tile for Sampleton')), '? q')
is('somebody else’s PO has the same number', dec(h(p('x@y.example'), 'PO 1041 is ready')), 'no: stranger')
is('a stranger who names two of them: it waits, with both', dec(h(p('mike.plumber@gmail.com'), 'Rough-in at 617 Lark Ridge and 8140 Quarry Bridge Rd')), '? q l')
is('he wrote about a job before: he’s known now', [say(M.decideMail({ ...D, met: { 'mike.plumber@gmail.com': { name: 'Mike', jobs: ['l'] } } }, h(p('mike.plumber@gmail.com'), 'Tomorrow at 8'))), M.whoMail({ ...D, met: { 'mike.plumber@gmail.com': { name: 'Mike', jobs: ['l', 'old'] } } }, 'mike.plumber@gmail.com').jobs], ['l only', ['l']])
is('ours to the client', dec({ from: me, to: [sam], cc: [], subject: 'Re: 617 Lark Ridge' }), 'l said ours')
is('ours to someone private: never', dec({ from: me, to: [p('aunt@gmail.com')], cc: [], subject: 'Sunday' }), 'no: stranger')
is('only between us: it stays in the mailbox', dec({ from: me, to: [p('estimating@ourtile.example')], cc: [], subject: '617 Lark Ridge, what do we pay him' }), 'no: us')
is('…a paper sent on, with its job', dec({ from: me, to: [p('estimating@ourtile.example')], cc: [], subject: 'Fwd: 8140 Quarry Bridge Rd quantities' }, { names: ['Quantities.pdf'] }), 'q said ours us')
is('sent from Tile OS itself: it’s here already', dec(h(p('office@ourtile.example'), 'PO-1041', { ours: '1' })), 'no: ours')
is('an answer in a conversation that’s here', dec(h(p('new.person@gmail.com'), 'Re: Question'), { talk: [{ jobId: 'l' }] }), '?')
is('…in one that isn’t about a job', dec(h(sam, 'Re: Lunch'), { talk: [{ out: true }] }), 'no: out')
is('he copies someone we don’t know: still his', dec(h(sam, 'Lark', { cc: [p('partner@gmail.com')] })), 'l said')
is('a stranger copies someone we know: only when it names a job', [dec(h(p('x@y.example'), 'Hi all', { cc: [sam] })), dec(h(p('x@y.example'), 'Schedule for 617 Lark Ridge', { cc: [sam] }))], ['no: stranger', 'l said'])

/* ---- the same conversation, the same email, in every mailbox */
is('a conversation', [M.threadOf({ mid: 'a@x', refs: [], id: '1' }) === M.threadOf({ mid: 'c@x', refs: ['a@x', 'b@x'], id: '9' }), M.mailId({ mid: 'a@x', id: '1' }) === M.mailId({ mid: 'a@x', id: '2' }), M.mailId({ mid: 'a@x', id: '1' }) === M.mailId({ mid: 'b@x', id: '1' })], [true, true, false])
const many = new Set(Array.from({ length: 200000 }, (_, i) => M.hashOf(`CA+${i}@mail.example`))); is('200,000 names, no two the same', many.size, 200000)

/* ---- what it says */
const W = (t, o) => M.wordsOfMail({ text: t, ...o })
is('an answer from Gmail', W('Yes, Tuesday works.\n\nSam\n\nOn Tue, Dec 29, 2026 at 3:14 PM Yanky <yanky@ourtile.example>\nwrote:\n\n> Can we start Tuesday?\n> Yanky', { name: 'Sam Carver' }), 'Yes, Tuesday works.')
is('from Outlook', W('Please see attached.\r\n\r\nThanks,\r\nBen Stone\r\nRiverside Tile | Sales\r\n(732) 555-0101\r\nwww.riversidetile.example\r\n\r\n________________________________\r\nFrom: Yanky <yanky@ourtile.example>\r\nSent: Tuesday, December 29, 2026 3:14 PM\r\nTo: Ben Stone\r\nSubject: Quarry Bridge\r\n\r\nCan you send the sheet?', { name: 'Ben Stone' }), 'Please see attached.')
is('the warning on top, and the lawyers under it', W('CAUTION: This email originated from outside of the organization. Do not click links.\n\nThe floor is ready.\n\nThis email and any attachments are confidential and intended only for the addressee.', {}), 'The floor is ready.')
is('from a phone', W('ok thanks\n\nSent from my iPhone\n\nOn Dec 29, 2026, at 9:02 AM, Yanky <y@x.example> wrote:\n\nhi'), 'ok thanks')
is('only a thank-you: that’s what it says', W('Thanks,\nSam', { name: 'Sam Carver' }), (t) => /^Thanks/.test(t))
is('a list with a phone number in it isn’t a signature', W('Call these before you come:\nMike 732-555-0100\nJoe 732-555-0199\n\nGate code 4411'), 'Call these before you come:\nMike 732-555-0100\nJoe 732-555-0199\n\nGate code 4411')
is('his name with a phone under it, no "Thanks"', W('The shower pan is in.\n\nSam Carver\nProject manager, Oakline Builders\n732.555.0142\nsam@oakline.example', { name: 'Sam Carver' }), 'The shower pan is in.')
is('sent on: what was in it stays', W('See below, for Quarry Bridge\n\n---------- Forwarded message ---------\nFrom: Ben Stone <ben@riversidetile.example>\nDate: Tue, Dec 29, 2026 at 1:00 PM\nSubject: Quantities\nTo: Yanky <yanky@ourtile.example>\n\n12 boxes of the hex, 4 of the 12x24.\n\nBen Stone\n(732) 555-0101', { subject: 'Fwd: Quantities', name: 'Yanky' }), 'See below, for Quarry Bridge\n\nFrom Ben Stone:\n12 boxes of the hex, 4 of the 12x24.')
is('an email that’s only a page', M.wordsOfMail({ html: '<html><head><style>p{color:red}</style></head><body><p>Hi Yanky,</p><p>The tile for <b>Lark</b> is in &amp; ready.<br>Pick it up&nbsp;Friday.</p><div class="gmail_quote"><blockquote type="cite">old words</blockquote></div></body></html>' }), 'Hi Yanky,\nThe tile for Lark is in & ready.\nPick it up Friday.')
is('…with a table in it', M.wordsOfMail({ html: '<p>What we need:</p><table><tr><td>Hex mosaic</td><td>28 SF</td></tr><tr><td>12 x 24</td><td>330 SF</td></tr></table>' }), 'What we need:\nHex mosaic  28 SF\n12 x 24  330 SF')
is('…from Outlook, with what it answers under it', M.wordsOfMail({ html: '<div>Approved.</div><div id="appendonsend"></div><hr><div id="divRplyFwdMsg"><b>From:</b> Yanky<br><b>Sent:</b> Tuesday</div><div>Is it approved?</div>' }), 'Approved.')
is('a long one: cut at a word, and it says there’s more', (() => { const s = M.shortOf('word '.repeat(600)); return [s.more, s.body.length <= M.SHORT, /word$/.test(s.body)] })(), [true, true, true])
is('a subject by itself', ['Re: RE: Fwd: Quarry Bridge', 'Quarry Bridge', 'RE[2]: Tile'].map(M.bareSubject), ['Quarry Bridge', 'Quarry Bridge', 'Tile'])

/* ---- what came with it */
const F = (name, type, size, o = {}) => ({ id: '1', name, type, size, ...o })
is('files, and what isn’t one', [F('Quantities.pdf', 'application/pdf', 80_000), F('image001.png', 'image/png', 9_000, { inline: true }), F('IMG_2231.jpeg', 'image/jpeg', 2_400_000, { inline: true }), F('invite.ics', 'text/calendar', 900), F('logo.png', 'image/png', 30_000), F('winmail.dat', 'application/ms-tnef', 9000), F('tile.jpg', 'image/jpeg', 40_000), F('', 'image/gif', 43)].map(M.isFile), [true, false, true, false, false, false, true, false])
const K = (name, type, o) => M.fileKind({ name, type }, o)
is('what each is on the job', [K('Order 5521.pdf', 'application/pdf', { store: 'Riverside Tile' }), K('Quantity_sheet.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'), K('A-101 floor plan.pdf', 'application/pdf', { store: 'Riverside Tile' }), K('IMG_1.jpg', 'image/jpeg'), K('Contract.pdf', 'application/pdf'), K('doc1.pdf', 'application/pdf', { subject: 'Re: Tile selections' }), K('Invoice 22.pdf', 'application/pdf', { subject: 'Tile' })], ['paperwork', 'paperwork', 'plans', 'photo', 'other', 'paperwork', 'other'])
is('its record on the job', M.mailFile({ id: 'mail.x', mail: { subject: 'Quantities', store: 'Riverside Tile' } }, { i: 0, path: 'mail/x/0.pdf', type: 'application/pdf', size: 5, name: 'Sheet.pdf' }, { jobId: 'q', day: 'Dec 30', who: 'Ben Stone' }), { id: 'mail.x.0', jobId: 'q', name: 'Sheet.pdf', size: 5, type: 'application/pdf', kind: 'paperwork', path: 'mail/x/0.pdf', by: '', at: 'Dec 30', from: 'Ben Stone by email', mail: true })

is('a sheet we sent out ourselves isn’t the store’s paperwork; one that was sent on between us is', [{ echo: true }, { echo: true, us: true }].map((x) => M.mailFile({ id: 'm', mail: { subject: 'Quantities', ...x } }, { i: 0, path: 'p', type: 'application/pdf', name: 'Quantities.pdf' }, { jobId: 'q', day: 'Dec 30', who: 'Yanky' }).kind), ['other', 'paperwork'])

/* ---- what it's about, and who it's for */
const T = (subject, words = '', store) => M.mailTopic({ subject, words, store })
is('a bill, a price, the job', [T('Invoice for 617 Lark Ridge'), T('Quarry Bridge', 'Did you get the check we sent?'), T('Need a quote for 3 bathrooms'), T('Lark', 'When is your crew coming?'), T('Photos')], ['money', 'money', 'price', null, 'job'])
is('a tile store’s paper with prices is the tile paperwork; what’s owed is a bill', [T('Quote 5521', 'Attached is the quote', 'Riverside Tile'), T('Invoice 5521 Quarry Bridge', '', 'Riverside Tile'), T('Statement, past due', '', 'Riverside Tile')], ['job', 'job', 'money'])
is('a bill’s papers stay with the bill', [M.filesGoIn({ topic: 'money' }), M.filesGoIn({ topic: 'price' }), M.filesGoIn({ topic: 'price', echo: true }), M.filesGoIn({ topic: 'job', echo: true })], [false, true, false, true])
is('who it was written to', [M.mailFor(D, { to: [p('estimating@ourtile.example')], cc: [me] }), M.mailFor(D, { to: [sam], cc: [me] }), M.mailFor(D, { to: [p('yanky.private@gmail.com')], cc: [] }, 'yanky.private@gmail.com', { 'yanky.private@gmail.com': 'ys' }), M.mailFor(D, { to: [p('list@x.example')], cc: [] }, 'books.ourtile@gmail.com')], ['est', 'ys', 'ys', 'acc'])
console.log(`${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0)
