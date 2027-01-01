/* (Dec 30, 19:23, Jacob: "why didn't I get a notification if he sent it back to me?") Someone answers on the page his link opens, with Tile
 * OS closed: whoever sent it hears it. A made-up database, a made-up phone and made-up email: nothing goes out. node checks/told.mjs */
import { load } from './loadts.mjs'
import { fakeDb } from './fakedb.mjs'
let ok = 0, bad = 0
const is = (w, g, x = true) => { const good = typeof x === 'function' ? x(g) : JSON.stringify(g) === JSON.stringify(x); if (good) ok++; else { bad++; console.log('✗', w, '\n   got ', JSON.stringify(g), '\n   want', typeof x === 'function' ? '(a rule)' : JSON.stringify(x)) } }
const said = []; console.error = (...a) => said.push(a.map(String).join(' '))
process.env.LIST_LINK_SECRET = 'made-up'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'made-up'; process.env.RESEND_API_KEY = 'made-up'
const F = fakeDb(); globalThis.__db = F.db
const phones = [], mails = []; let busy = false
globalThis.fetch = async (url, o = {}) => {
  const u = String(url)
  if (/push\.example/.test(u)) { if (busy) return { ok: false, status: 503, json: async () => ({}), text: async () => '' }; phones.push(u.split('/').pop()); return { ok: true, status: 201, json: async () => ({}), text: async () => '' } }
  if (/resend\.com\/domains/.test(u)) return { ok: true, status: 200, json: async () => ({ data: [{ name: 'tiles.example', status: 'verified' }] }), text: async () => '' }
  if (/resend\.com\/emails/.test(u)) { const b = JSON.parse(o.body || '{}'); mails.push({ to: b.to, cc: b.cc, bcc: b.bcc, from: b.from, subject: b.subject, html: b.html }); return { ok: true, status: 200, json: async () => ({ id: 'mail-1' }), text: async () => '' } }
  return { ok: true, status: 200, json: async () => ({ data: [] }), text: async () => '' }
}
const b64 = (b) => Buffer.from(b).toString('base64url')
const phone = async (person, name) => { const k = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']); F.rows.push({ table: 'tileos_push', endpoint: `https://push.example/${name}`, p256dh: b64(await crypto.subtle.exportKey('raw', k.publicKey)), auth: b64(crypto.getRandomValues(new Uint8Array(16))), person, tz: 'America/New_York', user_id: 'u-' + person }) }
await phone('ys', 'yanky-iphone'); await phone('yakov', 'yakov-android'); await phone('dg', 'david-iphone')
F.put('jobs', 'j', { id: 'j', name: '48 Harbor Lane', address: '48 Harbor Lane, Lakewood' })
F.put('team', 'ys', { key: 'ys', first: 'Yanky', role: 'owner', email: 'yanky@tiles.example' }); F.put('team', 'dg', { key: 'dg', first: 'David', role: 'owner', email: 'david@tiles.example' })
F.put('team', 'yakov', { key: 'yakov', first: 'Yakov', role: 'site', email: 'yakov@tiles.example' }); F.put('team', 'leo', { key: 'leo', first: 'Leo', role: 'crew', email: 'leo@crew.example' })
F.put('rules', 'k:email', { cc: ['copies@tiles.example'] })
const K = await load('lib/pocheck.server.ts'), O = await load('lib/po.server.ts'), L = await load('lib/poline.ts'), R = await load('lib/remind.server.ts')
const lines = [{ item: 'Floor tile', itemId: 'f', n: 100, rate: 6, qty: '100 SF', amount: 600, room: 'Powder room' }, { item: 'Wall tile', itemId: 'w', n: 200, rate: 8, qty: '200 SF', amount: 1600, room: 'Powder room' }]
const po = (more = {}) => F.put('ipos', 'PO-9', { id: 'PO-9', jobId: 'j', crew: 'leo', status: 'Draft', date: 'Dec 30', lines, changes: [], log: [{ date: 'Dec 30', who: 'ys', text: 'Sent to David to approve' }, { date: 'Dec 30', who: 'system', text: 'Sent to David by email' }], check: { who: 'David', key: 'dg', from: 'Yanky', at: '2026-12-30T19:00:00Z' }, ...more })
const last = () => F.rows.filter((r) => r.collection === 'notices').map((r) => r.data).pop(), clear = () => { phones.length = mails.length = 0 }
const tok = K.checkToken('PO-9'), form = (pay) => ({ v: L.stampOf(lines), k: ['0', '1'], item: lines.map((l) => l.item), qty: lines.map((l) => l.qty), rate: ['6', '8'], pay })
const link = (h) => decodeURIComponent(/href="([^"]+)"/.exec(h.replace(/&amp;/g, '&'))?.[1] || '')

/* ---- David sends it back */
po(); await K.openedAnswer(tok, { do: 'back', ...form(['600', '1600']), note: 'The walls are too high' })
is('it’s in the Inbox, as an answer, with his own words', [last().answer, last().text, last().unread, last().by, last().open], [{ head: 'David sent back Leo’s PO', more: '“The walls are too high”' }, 'David sent back Leo’s PO · 48 Harbor Lane. “The walls are too high”', true, 'dg', { t: 'ipo', id: 'PO-9' }])
is('the phone of whoever runs the jobs: not his own, not the site manager’s', phones, ['yanky-iphone'])
is('an email to whoever sent it, nobody copied', [mails.length, mails[0].to, mails[0].cc, mails[0].bcc, mails[0].subject], [1, ['yanky@tiles.example'], undefined, undefined, 'David sent back Leo’s PO · 48 Harbor Lane'])
is('…with his words, how much, and the PO one tap away', [/The walls are too high/.test(mails[0].html), /\$2,200/.test(mails[0].html), /Hi Yanky/.test(mails[0].html), link(mails[0].html)], [true, true, true, 'https://cobblestone.lovable.app/?open={"t":"ipo","id":"PO-9"}#/today'])
await R.remindNow(); is('the every-minute check doesn’t say it again', phones, ['yanky-iphone'])
/* ---- he changes it and sends it on */
clear(); po(); await K.openedAnswer(tok, { do: 'send', ...form(['500', '1600']) })
is('sent on with a change: what he did; what he changed is in the email', [last().answer, /He changed: Floor tile/.test(mails.find((m) => m.to[0] === 'yanky@tiles.example').html), F.get('ipos', 'PO-9').status], [{ head: 'David sent Leo his PO' }, true, 'Sent'])
is('…told the same way', [phones, mails.filter((m) => m.to[0] === 'yanky@tiles.example').length], [['yanky-iphone'], 1])
clear(); await K.openedAnswer(tok, { do: 'send', ...form(['500', '1600']) }); is('tapped twice: said once', [phones, mails], [[], []])
/* ---- (Dec 30, 20:53) WhatsApp goes by hand: Leo has a number, so David approves it and whoever made it sends it on */
{
  const leo = F.get('team', 'leo'); F.put('team', 'leo', { ...leo, phone: '(732) 555-0142' }); clear(); po()
  const before = await (await K.openedPage(tok)).text(); is('David’s page: what happens after, and one word on the button', [/this one is for you to approve\. Then Yanky sends it to Leo\./.test(before.replace('the office', 'Yanky')), /<span>Approve<small>(Yanky|the office) sends it to Leo/.test(before), /Approve and send/.test(before)], [true, true, false])
  await K.openedAnswer(tok, { do: 'send', ...form(['500', '1600']) }); const y = F.get('ipos', 'PO-9'), mine = mails.find((m) => m.to[0] === 'yanky@tiles.example')
  is('approved: it’s to send on, his email has it already', [y.status, y.own, y.missed ?? null, y.by, y.log.slice(-2).map((l) => l.text)], ['Sent', true, null, ['email'], ['David approved it. He changed: Floor tile, Powder room: pay $600 → $500', 'Sent to Leo by email']].map((x, i) => x) && ((g) => g[0] === 'Sent' && g[1] === true && g[2] === null && g[3].join() === 'email' && /^David approved it\. He changed:/.test(g[4][0]) && g[4][1] === 'Sent to Leo by email'))
  is('the phone: what happened, and the address', [last().answer, phones], [{ head: 'David approved Leo’s PO' }, ['yanky-iphone']]); is('the email: what he changed, and what’s left', [/He changed: Floor tile/.test(mine.html), /It’s in Leo’s email\. Open it to send it on WhatsApp too\./.test(mine.html)], [true, true])
  const after = await (await K.openedPage(tok)).text(); is('his page after: Leo has it (his email)', /Leo has it now\./.test(after), true)
  /* no email: only by hand */
  F.put('team', 'leo', { ...leo, phone: '(732) 555-0142', email: undefined }); clear(); po(); await K.openedAnswer(tok, { do: 'send', ...form(['600', '1600']) }); const z = F.get('ipos', 'PO-9')
  is('no email: approved, and nothing says it was sent', [z.own, z.by ?? null, z.missed ?? null, z.log[z.log.length - 1].text], [true, null, null, 'David approved it']); is('…the email to whoever made it says what to do', /No changes\. Open it to send it to Leo\./.test(mails[0].html), true)
  is('his page: it’s on its way from the office', /(Yanky|the office) sends it to Leo\./.test((await (await K.openedPage(tok)).text())), true)
  /* a change to the PO he got by hand last week, approved: this one isn't with him yet */
  clear(); po({ status: 'Accepted', rev: 1, mine: '2026-12-20T15:00:00Z', by: ['WhatsApp'], check: { who: 'David', key: 'dg', at: '2026-12-30T10:00:00Z', from: 'Yanky', lines } }); await K.openedAnswer(tok, { do: 'send', ...form(['600', '1600']) }); const r2 = F.get('ipos', 'PO-9')
  is('a revision: the one before was sent, this one still has to be', [r2.rev, r2.status, r2.own, r2.mine ?? null, r2.by ?? null], [2, 'Sent', true, null, null])
  /* his link opened before the phone that sent it has saved it: it looks again by itself, then says what's so */
  F.rows.splice(F.rows.findIndex((r) => r.collection === 'ipos'), 1); const soon = await K.openedPage(tok), late = await K.openedPage(tok, { look: 8 }); is('too early: it opens by itself in a moment', [soon.status, /http-equiv="refresh" content="4;url=\?look=1"/.test(await soon.text())], [404, true]); is('…not for ever', [/refresh/.test(await late.clone().text()), /isn’t waiting for you anymore/.test(await late.text())], [false, true])
  const his0 = O.poToken('PO-9', 'leo'), h0 = await (await O.poPage(his0)).text(); is('the installer’s the same; a link that was changed never', [/look=1/.test(h0), /refresh/.test(await (await O.poPage(his0 + 'x')).text())], [true, false])
  F.put('team', 'leo', leo); po(); await K.openedAnswer(tok, { do: 'send', ...form(['500', '1600']) })
}
/* ---- the installer answers */
const his = O.poToken('PO-9', 'leo')
/* (Jan 1, 11:48: "If he turns it down, why did I only get an email? All the people in the team should get, like Yakov, David, whatever") */
clear(); await O.poAnswer(his, { answer: 'no', rev: '1', reason: 'Too far', note: 'Call me' }); const at = Date.parse(F.get('ipos', 'PO-9').answer.at)
is('he can’t: said right then, with why, for the whole team', [last().id, last().answer, last().team, [...phones].sort(), mails[0].subject], [`ipo-PO-9-1-no-${at}`, { head: 'Leo can’t take the job', more: 'Too far. Call me' }, true, ['david-iphone', 'yakov-android', 'yanky-iphone'], 'Leo can’t take the job · 48 Harbor Lane'])
is('…each gets his own email, whoever sent it first, the installers none', mails.map((m) => m.to), [['yanky@tiles.example'], ['david@tiles.example'], ['yakov@tiles.example']])
is('…by his own name, and only the office is told how much', mails.map((m) => [/Hi (\w+)/.exec(m.html)[1], /\$2,\d00/.test(m.html), /His pay/.test(m.html), /Open it in Tile OS/.test(m.html)]), [['Yanky', true, true, true], ['David', true, true, true], ['Yakov', false, false, true]])
await R.remindNow(); is('…and it’s not said again a minute later', phones.length, 3)
{ const keep = F.get('team', 'dg'); F.put('team', 'dg', { ...keep, status: 'off' }); F.put('rules', 'k:poCheck', { on: true, name: 'David Sample', email: 'david@tiles.example' }); clear(); po({ status: 'Sent', check: undefined }); await O.poAnswer(his, { answer: 'no', rev: '1', reason: 'Too far' })
  is('whoever approves the POs isn’t on the team list: told too, with nothing to sign in to', mails.filter((m) => m.to[0] === 'david@tiles.example').map((m) => [/Hi David/.test(m.html), /Open it in Tile OS/.test(m.html)]), [[true, false]]); F.put('team', 'dg', keep); F.rows.splice(F.rows.findIndex((r) => r.collection === 'rules' && r.id === 'k:poCheck'), 1); po({ status: 'Sent', check: undefined }); await O.poAnswer(his, { answer: 'no', rev: '1', reason: 'Too far', note: 'Call me' }); await R.remindNow() }
clear(); await O.poAnswer(his, { answer: 'no', rev: '1' }); is('once', [phones.length, mails.length], [0, 0])
clear(); po({ status: 'Sent', check: undefined, log: [{ who: 'ys', text: 'Sent to Leo' }] }); await O.poAnswer(his, { answer: 'yes', rev: '1' })
is('he accepts: everyone’s app and phone, one email to whoever sent it', [last().answer, last().team, [...phones].sort(), mails.map((m) => m.to)], [{ head: 'Leo accepted his PO' }, true, ['david-iphone', 'yakov-android', 'yanky-iphone'], [['yanky@tiles.example']]])
/* ---- his name isn't on his record: it's still written like a name */
F.put('team', 'leo', { key: 'leo', role: 'crew' }); clear(); po(); await K.openedAnswer(tok, { do: 'back', ...form(['600', '1600']), note: 'x' }); is('“leo” is Leo', last().answer.head, 'David sent back Leo’s PO'); F.put('team', 'leo', { key: 'leo', first: 'Leo', role: 'crew', email: 'leo@crew.example' })
/* ---- one of a few who were asked */
F.put('asks', 'a1', { id: 'a1', jobId: 'j', by: 'ys', ests: ['e1'], list: [{ crew: 'leo', lines }] })
clear(); await K.openedAnswer(K.askToken('a1', 'leo'), { do: 'price', v: L.stampOf(lines), k: ['0', '1'], rate: ['7', '8'], pay: ['700', '1600'] })
is('his own price', [last().answer, last().open, phones], [{ head: 'Leo wants $2,300', more: 'Yours was $2,200' }, { t: 'book', jobId: 'j', ests: ['e1'] }, ['yanky-iphone', 'david-iphone']])
/* ---- nobody knows who sent it, and David is an owner too: never to himself */
clear(); po({ log: [] }); await K.openedAnswer(tok, { do: 'back', ...form(['600', '1600']), note: 'x' }); is('not known who sent it: the other owner, never him', mails.map((m) => m.to), [['yanky@tiles.example']])
F.put('team', 'ys', { key: 'ys', first: 'Yanky', role: 'owner' }); clear(); po(); await K.openedAnswer(tok, { do: 'back', ...form(['600', '1600']), note: 'x' }); is('no email for the one who sent it: not to David about himself', [mails.length, phones], [0, ['yanky-iphone']]); F.put('team', 'ys', { key: 'ys', first: 'Yanky', role: 'owner', email: 'yanky@tiles.example' })
/* ---- when one of the three doesn't work */
clear(); busy = true; po(); await K.openedAnswer(tok, { do: 'back', ...form(['600', '1600']), note: 'Again' }); busy = false
is('the phone’s service is busy: the email still goes', [phones, mails.length], [[], 1])
await R.remindNow(); is('…and the phone gets it a minute later', phones, ['yanky-iphone'])
clear(); delete process.env.RESEND_API_KEY; po(); await K.openedAnswer(tok, { do: 'back', ...form(['600', '1600']), note: 'No email here' }); is('no email set up: the Inbox and the phone', [last().answer.more, phones], ['“No email here”', ['yanky-iphone']])
is('his page says it’s done, whatever happened', F.get('ipos', 'PO-9').check.ok, false)
console.log(`${ok} ok, ${bad} failed`); if (bad) console.log(said.slice(0, 5).join('\n')); process.exit(bad ? 1 : 0)
