/* the parts with no screen: many at once, the price used most, the pages' answers, who a PO reaches. node checks/unit.mjs (APP set) */
import { createRequire } from 'node:module'; import path from 'node:path'; import fs from 'node:fs'; import { pathToFileURL } from 'node:url'
const APP = process.env.APP || '/home/claude/tile-path-os', req = createRequire(APP + '/package.json'), esbuild = req('esbuild')
let ok = 0, bad = 0
const is = (w, g, x = true) => { const good = typeof x === 'function' ? x(g) : JSON.stringify(g) === JSON.stringify(x); if (good) ok++; else { bad++; console.log('✗', w, '\n   got ', JSON.stringify(g), '\n   want', typeof x === 'function' ? '(a rule)' : JSON.stringify(x)) } }
async function load(entry) {
  const out = `/tmp/unit-${path.basename(entry).replace(/\W/g, '')}-${process.pid}.mjs`
  await esbuild.build({ entryPoints: [path.join(APP, 'src', entry)], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', define: { 'import.meta.env.DEV': 'false', 'import.meta.env': '{}', __BUILT__: '""' }, jsx: 'automatic', loader: { '.svg': 'text', '.png': 'dataurl' }, nodePaths: [APP + '/node_modules'],
    plugins: [{ name: 'app', setup(b) { b.onResolve({ filter: /^@\/integrations\/supabase\/client(\.server)?$/ }, () => ({ path: 'db', namespace: 'stub' })); b.onResolve({ filter: /^@tanstack\/react-start/ }, () => ({ path: 'start', namespace: 'stub' }))
      b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ contents: a.path === 'db' ? 'export const supabaseAdmin = globalThis.__db; export const supabase = globalThis.__db' : 'const f = () => { const o = () => {}; o.middleware = () => o; o.validator = () => o; o.inputValidator = () => o; o.handler = () => o; return o }; export const createServerFn = f, createMiddleware = () => { const m = { server: () => m, client: () => m, middleware: () => m }; return m }, getRequest = () => null', loader: 'js' }))
      b.onResolve({ filter: /^@\// }, (a) => { const p = path.join(APP, 'src', a.path.slice(2)); for (const e of ['', '.ts', '.tsx', '/index.ts', '/index.tsx']) if (fs.existsSync(p + e) && fs.statSync(p + e).isFile()) return { path: p + e } }) } }],
    banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" } })
  const m = await import(pathToFileURL(out).href); fs.unlinkSync(out); return m
}
/* ---- what's a heading on an estimate, and what's a note */
const H = await load('lib/estheads.ts')
is('headings', [['U/S'], ['LAUNDRY'], ["TUB BATHROOM #1(8.25x10 -26 -2doors) 8' ceiling - half tiled"], ['Master bathroom (10x12)'], ['2ND FL'], ['Kitchen backsplash'], ['BATHROOM #2 (Master Bath)', 'BATHROOM #2 (Master Bath)'], ["POWDER ROOM (w3.25LF) 4' - wall tile only", '-'], ['TILE TUB PLATFORM AND FACE'], ['UNIT 82'], ['Hall bath - full height']].filter(([a, b]) => !H.headish(a, b)), [])
is('notes, not headings', [['Complete installation as described above'], ['Price includes thinset and grout'], ['Waterproofing', 'Waterproofing'], ['NOTE: PRICE INCLUDES LABOR ONLY'], ['Tile supplied by others'], ['Install floor tile in the bathroom'], ['Floor tile installation', 'Floor Tile Install'], ['Grout to be selected by client'], ['Thank you for your business']].filter(([a, b]) => H.headish(a, b)), [])
is('a heading taken apart, in its own words', ["TUB BATHROOM #1(8.25x10 -26 -2doors) 8' ceiling - half tiled", 'UNIT 82', 'Hall bath - full height', 'U/S'].map((x) => { const h = H.headParts(x); return [h.name, h.more] }), [['TUB BATHROOM #1', "(8.25x10 -26 -2doors) 8' ceiling - half tiled"], ['UNIT 82', ''], ['Hall bath', 'full height'], ['U/S', '']])
is('…and on a PO', H.areaParts("TUB BATHROOM #1(8.25x10 -26 -2doors) 8' ceiling - half tiled"), { name: 'Tub bathroom #1', more: "8.25x10 -26 -2doors · 8' ceiling - half tiled" })
/* ---- what reaches a phone with the app closed: one message in the morning, then only what matters */
const Ph = await load('lib/remind.server.ts')
const day = '2026-12-28', saved = day, now = (min) => ({ day, min }), names = { ys: 'Yanky', yakov: 'Yakov', office: 'Hudy' }, roles = { ys: 'owner', yakov: 'site', office: 'office' }
const base = { nameOf: (k) => names[k], roleOf: (k) => roles[k], nowMs: Date.parse('2026-12-28T15:00:00Z') }
const task = (id, owner, due, o = {}) => ({ data: { id, title: 'Thing ' + id, owner, state: 'now', due, log: [], ...o }, saved })
const note = (id, text, o = {}) => ({ data: { id: `n${id}${Date.parse('2026-12-28T14:58:00Z')}`, text, unread: true, ...o }, saved, at: base.nowMs })
const got = (who, tasks, min, o = {}) => Ph.dueFor(who, tasks, o.meets || [], () => '', now(min), { ...base, ...o })
const inbox = [note('a', 'Done · Needs self level · Yakov', { for: ['ys'] }), note('b', 'Yakov sent the daily update · 118 Park'), note('c', 'New from Yakov: Call the plumber', { for: ['ys'] }), note('d', 'Leo turned down PO-1053. Price too low', { kind: 'money', open: { t: 'ipo', id: 'PO-1053' } }), note('e', '47 Blue River · estimate #2065 was changed in QuickBooks'), note('f', 'Crews tomorrow, from Yakov: 118 Park 3 · 3 people')]
is('the Inbox: only what someone sent him, and an answer on a PO', got('ys', [], 900, { notices: inbox, part: 'timed' }).map((m) => m.title), ['New from Yakov', 'Leo turned down PO-1053. Price too low'].map((x, i) => (i ? 'Tile OS' : x)))
is('the site manager: not the PO', got('yakov', [], 900, { notices: inbox.slice(3), part: 'timed' }).length, 0)
const pile = [...Array.from({ length: 6 }, (_, i) => task('t' + i, 'ys', 'Today')), ...Array.from({ length: 50 }, (_, i) => task('l' + i, 'ys', 'Dec 10')), ...Array.from({ length: 9 }, (_, i) => task('y' + i, 'yakov', 'Dec 10'))]
const am = got('ys', pile, 460, { part: 'digest', missed: ['Yakov didn’t send today’s crew list'], meets: [{ id: 'm1', title: 'Job review', date: day, start: 15 * 60, people: ['ys'] }] })
is('the morning: one message', am.map((m) => [m.title, m.body]), [['Good morning. 7 for today, 50 late', 'Yakov didn’t send today’s crew list. First: 3 PM Job review. Late on the team: Yakov 9']])
is('1 PM: nothing', got('ys', pile.map((x) => ({ ...x, data: { ...x.data, urgent: true } })), 790, { part: 'digest' }), [])
is('5:30: only whoever is out at the jobs', [got('ys', pile, 1052, { part: 'digest' }).length, got('yakov', [task('q', 'yakov', 'Today')], 1052, { part: 'digest' }).map((m) => m.title)], [0, ['Did you do it?']])
is('a to-do at its time, a meeting soon', got('ys', [task('p', 'ys', 'Today', { at: '3 PM' })], 900, { part: 'timed', meets: [{ id: 'm1', title: 'Job review', date: day, start: 910, people: ['ys'] }] }).map((m) => m.title), ['Due now · 3 PM', 'In 10 min · 3:10 PM'])
is('the crew list wasn’t sent: whoever sends it, and the admin', ['yakov', 'ys', 'office'].map((w) => Ph.crewMissed(w, now(460), { rules: {}, jobs: { a: { stage: 'installation' } }, roleOf: base.roleOf, nameOf: base.nameOf, people: ['ys', 'yakov', 'office'] })), [['Send today’s crew list'], ['Yakov didn’t send today’s crew list'], []])
/* ---- the installer's own page: what's done leaves the list, "2 done" at the job's end */
const Lp = await load('lib/listpage.ts')
const lpage = Lp.renderList({ name: 'Leo', jobs: [{ name: '530 Mark', items: [{ kind: 'touch', id: 'a', text: 'Regrout the niche', media: [] }, { kind: 'touch', id: 'b', text: 'Clean the haze', done: 'his', undo: true, media: [] }, { kind: 'touch', id: 'c', text: 'Caulk the tub', done: 'checked', media: [] }] }] })
is('the installer’s page: done is folded, not crossed out', [/line-through/.test(lpage), /<details class="fold"><summary>.*2 done/.test(lpage), lpage.indexOf('Clean the haze') > lpage.indexOf('<details'), lpage.indexOf('Regrout the niche') < lpage.indexOf('<details'), /1 to do on 1 job/.test(lpage)], [false, true, true, true, true])
/* ---- many at once */
const B = await load('tileos/features/pobulk.ts')
const L = (item, n, unit, rate, room = 'Hall', extra = {}) => ({ item, itemId: item.toLowerCase().replace(/\W+/g, '-'), n, qty: `${n} ${unit}`.trim(), rate, amount: Math.round(n * rate), room, ...extra })
const rows = [L('Floor Tile Install', 100, 'SF', 6), L('Wall Tile Install', 200, 'SF', 8), L('Shower Floor Install', 20, 'SF', 15), L('Floor Border', 40, 'LF', 4), L('Niche Install', 2, '', 100), L('Floor Tile Install', 50, 'SF', 6, 'Laundry'), L('Backsplash Install', 30, 'SF', 14, 'Kitchen')]
is('floors: not a shower’s, not a border', rows.map(B.isFloor), [true, false, false, false, false, true, false]); is('walls: not a backsplash', rows.map(B.isWall), [false, true, false, false, false, false, false])
const r1 = B.bulkApply(rows, 'floors', 'rate', 5.5); is('all floors to $5.50', [r1.hit, r1.before, r1.after], [[0, 5], 3680 + 420 - 0, 3680 + 420 - 75].map((x, i) => (i ? rows.reduce((n, l) => n + l.amount, 0) - (i === 2 ? 75 : 0) : x)))
{ const H = await load('lib/estheads.ts'), A = (room, floor) => ({ room, floor })
  is('areas under their floors, in the order they come', H.byFloor([A('Kitchen', '1st floor'), A('Bath', '2nd floor'), A('Den', '1st floor'), A('Mat', '')]).map((g) => [g.floor, g.areas.map((a) => a.room)]), [['1st floor', ['Kitchen', 'Den']], ['2nd floor', ['Bath']], ['Other areas', ['Mat']]])
  is('no floors: nothing is said', H.byFloor([A('Kitchen', ''), A('Bath', '')]).map((g) => g.floor), [''])
  is('floors with no rooms: their cards say it', [H.byFloor([A('Main floor', 'Main floor')]).map((g) => g.floor), H.byFloor([A('Main floor', 'Main floor'), A('Fireplace', '')]).map((g) => g.floor), H.byFloor([A('Main floor', 'Main floor'), A('Bath', '2nd floor')]).map((g) => g.floor)], [[''], [''], ['Main floor', '2nd floor']])
  is('its name once', [H.underFloor('Hall bathroom, 2nd floor (5x8) Tub', '2nd floor'), H.underFloor('Hall bathroom, 2nd floor', '2nd floor'), H.underFloor('Basement', 'Basement'), H.underFloor('Hall, 2nd floors', '2nd floor'), H.underFloor('Hall', '')], ['Hall bathroom (5x8) Tub', 'Hall bathroom', '', 'Hall, 2nd floors', 'Hall']) }
const r2 = B.bulkApply(rows, 'floors', 'less', 20); is('20% of the floors’ square feet off', [r2.rows[0].n, r2.rows[5].n, r2.off, r2.after - r2.before], [80, 40, 30, -180])
const r3 = B.bulkApply(rows, 'floors', 'less', 500); is('never less than none', [r3.rows[0].n ?? 0, r3.rows[5].n ?? 0, r3.off], [0, 0, 150])
const r4 = B.bulkApply(rows, 'all', 'percent', -10); is('10% off all of it', [r4.rows[0].rate, r4.rows[0].amount, r4.rows[4].amount], [5.4, 540, 180])
const r5 = B.bulkApply(rows, 'room:Laundry', 'percent', 20); is('one area up 20%', [r5.hit, r5.after - r5.before], [[5], 60])
is('each kind of work to pick, with how much of it', B.bulkGroups(rows).slice(0, 4).map((g) => [g.label, g.lines, g.sf, g.unit]), [['Everything', 7, 400, 'SF'], ['All floor tile', 2, 150, 'SF'], ['All wall tile', 1, 200, 'SF'], ['Floor Tile Install', 2, 150, 'SF']])
is('the same area twice is one', B.areasOf([...rows, L('Saddle', 1, '', 50)]).map((a) => [a.key, a.lines.length]), [['Hall', 6], ['Laundry', 1], ['Kitchen', 1]])
/* ---- the lines of a big house on the page */
const P = await load('lib/poline.ts')
const many = Array.from({ length: 140 }, (_, i) => L('Floor Tile Install', 10 + i, 'SF', 6, `Room ${i}`)), f = { k: many.map((_, i) => String(i)), item: many.map((l) => l.item), qty: many.map((l) => String(l.n)), rate: many.map(() => '6'), pay: many.map((l) => String(l.amount)) }
is('140 lines approved: 140 lines sent', P.linesFrom(many, f).length, 140); is('nothing touched, nothing changed', P.changesOf(many, P.linesFrom(many, f)), [])
is('in another order (area by area): still the same', P.changesOf(many, P.linesFrom(many, Object.fromEntries(Object.entries(f).map(([k, v]) => [k, [...v].reverse()])))), [])
/* ---- the price used most */
const Q = await load('tileos/features/qbrates.ts')
const D = (rate, date) => ({ rate, date })
is('the one used most, not the average', Q.mostUsed([D(6, '2026-01-01'), D(6, '2026-02-01'), D(9, '2026-03-01'), D(6, '2026-04-01')]), { rate: 6, used: 3 })
is('used as often: the one used last', Q.mostUsed([D(6, '2026-01-01'), D(6.5, '2026-05-01'), D(6, '2026-02-01'), D(6.5, '2026-03-01')]), { rate: 6.5, used: 2 }); is('none', Q.mostUsed([]), { rate: 0, used: 0 })
const C = await load('tileos/features/crewprices.ts')
const S = { rules: { crewRates: { leo: { a: 6, b: 7.25 } } }, items: [{ id: 'a', cost: 0 }, { id: 'b', cost: 0 }, { id: 'c', cost: 5 }, { id: 'd', cost: 5 }, { id: 'e', cost: 5 }] }
const R = (itemId, rate, used, was = rate) => ({ itemId, rate, used, was, n: used + 1, now: 0, own: false })
is('what’s missing goes in, a price someone typed never changes, one that was the middle one becomes the one used most', C.pricesToFill(S, { crews: [{ crew: 'leo', rates: [R('a', 8, 5, 8.5), R('b', 7, 4, 7.25), R('c', 6, 3), R('d', 5, 3), R('e', 9, 1)] }] }).map((x) => [x.itemId, x.rate, x.fresh]), [['b', 7, false], ['c', 6, true]])
{ const D = (lines, o = {}) => ({ ...S, rules: { crewRates: { leo: { a: 8, b: 7 } } }, items: [{ id: 'a', cost: 6 }, { id: 'b', cost: 5 }], ipos: [{ id: 'P1', crew: 'leo', status: 'Draft', lines, ...o }] }), read = { crews: [{ crew: 'leo', rates: [R('a', 8, 5, 8.5), R('b', 7, 4, 7.25)] }] }
  is('a draft made before takes his usual price: the old middle one, the standard one; one typed in stays', C.draftsToFill(D([{ itemId: 'a', rate: 8.5, n: 10, amount: 85 }, { itemId: 'b', rate: 5, n: 10, amount: 50 }, { itemId: 'b', rate: 9, n: 10, amount: 90 }]), read).map((x) => [x.at, x.rate]), [[0, 8], [1, 7]])
  is('a PO that’s out, or with David, is left alone', [C.draftsToFill(D([{ itemId: 'a', rate: 8.5, n: 1, amount: 9 }], { status: 'Sent' }), read).length, C.draftsToFill(D([{ itemId: 'a', rate: 8.5, n: 1, amount: 9 }], { check: { who: 'David' } }), read).length], [0, 0]) }
/* ---- the pages: approved, sent back, answered (a made-up database) */
process.env.LIST_LINK_SECRET = 'made-up'
const K = await load('lib/pocheck.server.ts')
const db = new Map(), sent = [], pushed = []
const io = { async read(c, id) { const d = db.get(c + '/' + id); return d ? { data: structuredClone(d.data), updated_at: d.at } : null }, async write(c, id, data, was) { const d = db.get(c + '/' + id); if (!d || d.at !== was) return false; db.set(c + '/' + id, { data: structuredClone(data), at: was + 1 }); return true }, async add(c, id, data) { db.set(c + '/' + id, { data, at: 1 }) }, async toCrew(p) { sent.push(p); return { did: ['WhatsApp'], bad: [], later: false } }, async push(m) { pushed.push(m) }, now: () => new Date('2026-12-28T20:00:00Z') }
const fresh = (more = {}) => { db.clear(); sent.length = pushed.length = 0; db.set('ipos/PO-9', { at: 1, data: { id: 'PO-9', jobId: 'j', crew: 'leo', status: 'Draft', date: 'Dec 28', lines: many, changes: [], log: [], check: { who: 'David', from: 'Yanky', at: '2026-12-28T19:00:00Z', sold: 90000 }, ...more } }); db.set('jobs/j', { at: 1, data: { id: 'j', name: '48 Harbor Lane', address: '48 Harbor Lane, Lakewood' } }); db.set('team/leo', { at: 1, data: { key: 'leo', first: 'Leo', phone: '7325550100' } }) }
const tok = K.checkToken('PO-9'), stamp = (l) => P.stampOf(l)
fresh(); const page = await (await K.openedPage(tok, {}, io)).text()
is('his page: whose, how much, one button', [/Leo’s pay · PO-9/.test(page), /Approve and send<span class="wide">&nbsp;to Leo/.test(page), (page.match(/name="k" value="\d+"/g) || []).length], [true, true, 140])
is('a link someone made up opens nothing', (await K.openedPage(tok.slice(0, -2) + 'xx', {}, io)).status, 404)
const pay = [...f.pay]; pay[0] = '100'
const res = await K.openedAnswer(tok, { do: 'send', v: stamp(many), ...f, pay }, io); is('approved', res.status, 303)
is('it’s sent, all of its lines, with what he changed', [db.get('ipos/PO-9').data.status, db.get('ipos/PO-9').data.lines.length, db.get('ipos/PO-9').data.lines[0].amount, sent.length, db.get('ipos/PO-9').data.check.changed.length], ['Sent', 140, 100, 1, 1])
await K.openedAnswer(tok, { do: 'send', v: stamp(many), ...f }, io); is('tapped twice: sent once', sent.length, 1)
fresh(); is('the office changed it meanwhile: shown again', (await K.openedAnswer(tok, { do: 'send', v: 'old', ...f }, io)).headers.get('location').endsWith('?changed=1'), true)
fresh(); await K.openedAnswer(tok, { do: 'back', v: stamp(many), ...f, note: 'Too high' }, io); is('sent back with his note', [db.get('ipos/PO-9').data.status, db.get('ipos/PO-9').data.check.ok, db.get('ipos/PO-9').data.check.note, sent.length], ['Draft', false, 'Too high', 0])
/* ---- (Dec 29, 13:07) "David said he didn't get a PO": the office sees when he opens it */
{ const at = () => db.get('ipos/PO-9').data.check.seen
  fresh(); await K.openedPage(tok, {}, io); is('WhatsApp looking at the link isn’t him', !at())
  await K.openedPage(tok, { person: true }, io); is('he opens it: when', at(), '2026-12-28T20:00:00.000Z')
  const n = db.get('ipos/PO-9').at; await K.openedPage(tok, { person: true }, io); is('again: the first time stays', [at(), db.get('ipos/PO-9').at], ['2026-12-28T20:00:00.000Z', n])
  await K.openedAnswer(tok, { do: 'send', v: stamp(many), ...f }, io); is('and he can still approve it after', [db.get('ipos/PO-9').data.status, at()], ['Sent', '2026-12-28T20:00:00.000Z']) }
/* the installer has a phone, WhatsApp wouldn't take it, no email: the office hears it isn't with him */
{ const was = io.toCrew; io.toCrew = async () => ({ did: [], bad: ['WhatsApp doesn’t let the office’s number write first'], later: false, own: true }); fresh(); await K.openedAnswer(tok, { do: 'send', v: stamp(many), ...f }, io); const d = db.get('ipos/PO-9').data; is('approved, and it didn’t reach the installer: his PO says so', [d.status, !!(d.own || d.missed), d.by || null], ['Sent', true, null]); io.toCrew = was }
/* ---- the emails */
const M = await load('lib/mailkit.ts')
const html = M.briefMail({ first: 'David', say: 'Open it <now>', job: 'A & B', total: '$1', sub: '2 lines', link: 'https://x/p/1', button: 'Open the PO', from: 'Yanky' })
is('one button, one link, nothing unescaped', [(html.match(/<a /g) || []).length, /<now>/.test(html), /A &amp; B/.test(html), /logo-email-white\.png/.test(html)], [1, false, true, true])
is('the company’s own logo is never on the green', [/logo-email-white/.test(M.mailFrame('x', { logo: 'v1' })), /api\/logo\?v=v1/.test(M.mailFrame('x', { logo: 'v1' }))], [false, true])
is('how big a job is', [M.sizeOf(many), M.sizeOf([{ room: 'A' }]), M.sizeOf([])], ['140 areas, 140 lines', '1 line', ''])
/* ---- (Dec 29, 10:51) a WhatsApp of ours: our page on a button, the number it goes from, and how far it got */
{
  const T = await load('lib/telnyx.server.ts'), LINK = 'https://cobblestone.lovable.app/p/c.PO-1053.abcdefghijklmnopqrstuvwx', words = `Hi David, please approve Philip’s PO for 48 Harbor Lane, $18,320. Open it to approve it or change it: ${LINK}`
  const net = (answer) => { const sent = []; const f = async (url, o = {}) => { const body = o.body ? JSON.parse(o.body) : undefined; const r = answer(url, body, sent.length) || { status: 200, json: { data: [] } }; if (/messages\/whatsapp$/.test(url)) sent.push(body); return { status: r.status, json: async () => r.json } }; return { f, sent } }
  const nums = { status: 200, json: { data: [{ phone_number: '+15550001111', coexistence_state: null }, { phone_number: '+17325550100', coexistence_state: 'active', messaging_profile_id: 'prof-1' }] } }
  const a = net((url) => (/phone_numbers/.test(url) ? nums : /messages\/whatsapp/.test(url) ? { status: 200, json: { data: { id: 'sid-1' } } } : null))
  const r1 = await T.sendWhatsApp('(732) 555-0199', words, 'k', a.f)
  is('sent: its id, and the office’s own number, not the other one there', r1, { ok: true, id: 'sid-1', from: '+17325550100' })
  is('our page is on a button, not in the words', a.sent[0].whatsapp_message, { type: 'interactive', interactive: { type: 'cta_url', body: { text: 'Hi David, please approve Philip’s PO for 48 Harbor Lane, $18,320. Open it to approve it or change it.' }, action: { name: 'cta_url', parameters: { display_text: 'Check the PO', url: LINK } } } })
  const plain = net((url) => (/messages\/whatsapp/.test(url) ? { status: 200, json: { data: { id: 'sid-2' } } } : null)); await T.sendWhatsApp('7325550199', 'See you at 9', 'k', plain.f)
  is('just words: just words', plain.sent[0].whatsapp_message, { type: 'text', text: { body: 'See you at 9', preview_url: false } })
  const no = net((url, body) => (/messages\/whatsapp/.test(url) ? (body.whatsapp_message.type === 'interactive' ? { status: 422, json: { errors: [{ code: '10015', title: 'Invalid', detail: 'cta_url is not allowed' }] } } : { status: 200, json: { data: { id: 'sid-3' } } }) : null)); const r3 = await T.sendWhatsApp('7325550199', words, 'k', no.f)
  is('no button allowed: the words with the link', [r3.ok, no.sent.length, no.sent[1].whatsapp_message.text.body === words, no.sent[1].whatsapp_message.text.preview_url], [true, 2, true, true])
  const old = net((url) => (/messages\/whatsapp/.test(url) ? { status: 400, json: { errors: [{ code: '131047', detail: 'Re-engagement message' }] } } : null)); const r4 = await T.sendWhatsApp('7325550199', words, 'k', old.f)
  is('more than a day: asked once, not twice', [r4.ok, r4.window, old.sent.length], [false, true, 1])
  is('how far, out of a report', [['message.sent', { to: [{ status: 'sent' }] }], ['message.finalized', { to: [{ status: 'delivered' }] }], ['message.read', { to: [{ status: 'read' }] }], ['message.finalized', { to: [{ status: 'delivery_unconfirmed' }] }], ['', { to: [{ status: 'queued' }] }], ['message.finalized', { to: [{ status: 'delivery_failed' }], errors: [{ code: '40008', title: 'Undeliverable', detail: '(#131026) Message undeliverable' }] }], ['message.finalized', { to: [{ status: 'failed' }], errors: [{ code: '40999', detail: 'Something odd' }] }]].map(([t, x]) => T.reportOf(t, x)),
    [{ state: 'sent' }, { state: 'delivered' }, { state: 'read' }, { state: 'sent' }, null, { state: 'failed', why: 'WhatsApp couldn’t deliver it. The number may not be on WhatsApp, or their WhatsApp is out of date.' }, { state: 'failed', why: 'WhatsApp says: Something odd' }])
  /* the server: reports onto the line, whichever comes first */
  const rows = new Map(), key = (c, id) => c + '|' + id, dig = (r, path) => { const parts = path.split(/->>?/); return parts.reduce((o, k) => (o == null ? o : o[k]), r) }
  let tick = 0
  const table = (name) => {
    const q = { f: [], n: 1e9 }
    const pick = () => [...rows.values()].filter((r) => r.table === name && q.f.every((x) => x(r)))
    const run = () => {
      if (q.op === 'upsert') { for (const r of [].concat(q.v)) { const k = key(r.collection || '', r.id ?? r.tag); if (q.o?.ignoreDuplicates && rows.has(k)) continue; rows.set(k, { table: name, ...JSON.parse(JSON.stringify(r)), updated_at: 'u' + ++tick }) } return { data: null, error: null } }
      const got = pick().slice(0, q.n)
      if (q.op === 'update') { got.forEach((r) => Object.assign(r, JSON.parse(JSON.stringify(q.v)), { updated_at: 'u' + ++tick })); return { data: got.map((r) => ({ id: r.id })), error: null } }
      if (q.op === 'delete') { got.forEach((r) => rows.delete(key(r.collection || '', r.id ?? r.tag))); return { data: got.map((r) => ({ id: r.id })), error: null } }
      return { data: JSON.parse(JSON.stringify(got)), error: null }
    }
    const o = { select: () => o, eq: (p, v) => { q.f.push((r) => dig(r, p) === v); return o }, like: (p, v) => { const re = new RegExp('^' + v.replace(/[.+]/g, '\\$&').replace(/%/g, '.*') + '$'); q.f.push((r) => re.test(String(dig(r, p) ?? ''))); return o }, in: (p, v) => { q.f.push((r) => v.includes(dig(r, p))); return o }, order: () => o, limit: (n) => { q.n = n; return o }, upsert: (v, x) => { q.op = 'upsert'; q.v = v; q.o = x; return o }, insert: (v) => { q.op = 'upsert'; q.v = v; return o }, update: (v) => { q.op = 'update'; q.v = v; return o }, delete: () => { q.op = 'delete'; return o }, maybeSingle: async () => { const r = run(); return { data: r.data?.[0] ?? null, error: null } }, then: (a, b) => Promise.resolve(run()).then(a, b) }
    return o
  }
  globalThis.__db = { from: table }
  process.env.WHATSAPP_HOOK_SECRET = 'made-up'
  const W = await load('lib/whatsapp.server.ts'), code = W.hookCode()
  const post = async (event_type, payload, at = '2026-12-29T15:43:00Z') => { const r = await W.takeWhatsApp(new Request(`https://x.test/api/whatsapp?k=${code}`, { method: 'POST', body: JSON.stringify({ data: { event_type, id: 'e' + Math.random(), occurred_at: at, payload } }) })); return [r.status, await r.json()] }
  const line = (id) => rows.get('notices|' + id)?.data?.wa
  await W.keepOurs({ id: 'wa.out.1', phone: '(732) 555-0199', body: 'Hi David', by: 'ys', sent: { ok: true, id: 'sid-aaaa-1111', from: '+17325550100' } })
  is('its line: WhatsApp’s id and the number it went from', [line('wa.out.1').sid, line('wa.out.1').us, line('wa.out.1').from, line('wa.out.1').state], ['sid-aaaa-1111', '+17325550100', '+17325550199', undefined])
  await post('message.sent', { id: 'sid-aaaa-1111', direction: 'outbound', to: [{ status: 'sent' }] }); is('sent', line('wa.out.1').state, 'sent')
  await post('message.read', { id: 'sid-aaaa-1111', direction: 'outbound', to: [{ status: 'read' }] }, '2026-12-29T15:50:00Z'); await post('message.finalized', { id: 'sid-aaaa-1111', direction: 'outbound', to: [{ status: 'delivered' }] })
  is('read, and “delivered” after it changes nothing', [line('wa.out.1').state, line('wa.out.1').stateAt], ['read', '2026-12-29T15:50:00.000Z'])
  is('a report before its line: kept', (await post('message.finalized', { id: 'sid-bbbb-2222', direction: 'outbound', to: [{ status: 'delivered' }] }))[1], { ok: true, kept: true })
  await post('message.sent', { id: 'sid-bbbb-2222', direction: 'outbound', to: [{ status: 'sent' }] }); is('…the furthest one', rows.get('waState|sid-bbbb-2222')?.data?.state, 'delivered')
  is('…asked for by the screen, and let go of', [(await W.statesOf(['sid-bbbb-2222']))['sid-bbbb-2222']?.state, rows.has('waState|sid-bbbb-2222')], ['delivered', false])
  await post('message.finalized', { id: 'sid-cccc-3333', direction: 'outbound', to: [{ status: 'delivered' }] }); await W.keepOurs({ id: 'wa.out.3', phone: '7325550199', body: 'x', sent: { ok: true, id: 'sid-cccc-3333' } }); is('…or put on it when the line comes', [line('wa.out.3').state, rows.has('waState|sid-cccc-3333')], ['delivered', false])
  await W.keepOurs({ id: 'wa.out.4', phone: '7325550199', body: 'x', by: 'ys', sent: { ok: true, id: 'sid-dddd-4444' } }); await post('message.finalized', { id: 'sid-dddd-4444', direction: 'outbound', to: [{ status: 'delivery_failed' }], errors: [{ detail: '131042 Business eligibility payment issue' }] })
  is('it didn’t go: why, and new in the inbox', [line('wa.out.4').state, /how the account is paid/.test(line('wa.out.4').failed), rows.get('notices|wa.out.4').data.unread], ['failed', true, true])
  is('a message from someone still comes in', [(await post('message.received', { id: 'in-1', from: { phone_number: '+17325550199' }, to: [{ phone_number: '+17325550100' }], type: 'WHATSAPP', body: { type: 'text', text: { body: 'Hello' } } }))[1], line('wa.in-1')?.body], [{ ok: true, kept: true }, 'Hello'])
  is('not signed: nothing', (await W.takeWhatsApp(new Request('https://x.test/api/whatsapp', { method: 'POST', body: '{}' }))).status, 401)
}
/* ---- (Dec 29, 11:14) what he says walking a job */
{
const { linesOf, plainSaid, roomIn, cleanWalk, stillsFor, walkPrompt } = await load('tileos/lib/walk.ts')
const S = (room, ...n) => n.map((x) => ({ key: room + '::' + x, room, surface: x, now: 'not started' }))
const spots = [...S('Family room', 'Floor', 'Floor border'), ...S('Top bathroom', 'Floor', 'Walls', 'Shower floor', 'Shower walls', 'Niche', 'Saddle'), ...S('Powder bathroom #1', 'Floor', 'Walls'), ...S('Powder bathroom #2', 'Floor'), ...S('Master bathroom', 'Floor', 'Walls', 'Shower floor', 'Shower walls'), ...S('Kitchen', 'Floor', 'Backsplash'), ...S('Laundry room', 'Floor'), ...S('Hallway', 'Floor'), ...S('Mudroom', 'Floor'), ...S('Living room fireplace', 'Fireplace surround'), ...S('Front entry', 'Floor'), ...S('Side entry', 'Floor')]
const rooms = Array.from(new Set(spots.map((x) => x.room)))
for (const [t, r] of [['okay this is the family room', 'Family room'], ['Family room.', 'Family room'], ['the master bath', 'Master bathroom'], ['primary bathroom', 'Master bathroom'], ['top bathroom', 'Top bathroom'], ['the upstairs bathroom', 'Top bathroom'], ['powder room number 1', 'Powder bathroom #1'], ['powder room two', 'Powder bathroom #2'], ['powder room', null], ['kitchen', 'Kitchen'], ['the laundry', 'Laundry room'], ['the hallway', 'Hallway'], ['mud room', 'Mudroom'], ['front entrance', 'Front entry'], ['side entrance', 'Side entry'], ['the entrance', null], ['the den', null], ['the floor is done', null], ['living room', 'Living room fireplace']]) is('room in: ' + t, roomIn(t, rooms), r)
const P = (t) => plainSaid(linesOf([{ from: 0, to: 10, text: t }]), spots).map((p) => `${p.room}|${p.keys.map((k) => k.split('::')[1]).join('+')}|${p.step}`)
const T = [
  ['Family room. See, the floor was done, but the border wasn’t done.', ['Family room|Floor|done', 'Family room|Floor border|no']],
  ['Family room, the floor is done and the border is not done yet.', ['Family room|Floor|done', 'Family room|Floor border|no']],
  ['This is the family room. The floor is finished. The border still needs to be done.', ['Family room|Floor|done', 'Family room|Floor border|no']],
  ['So the family room floor is done, border isn’t.', ['Family room|Floor|done', 'Family room|Floor border|no']],
  ['Top bathroom is all done.', ['Top bathroom|Floor+Walls+Shower floor+Shower walls+Niche+Saddle|done']],
  ['Top bathroom, everything is done except the niche is not done.', ['Top bathroom|Floor+Walls+Shower floor+Shower walls+Niche+Saddle|done', 'Top bathroom|Niche|no']],
  ['Kitchen. We finished the floor, backsplash is not started.', ['Kitchen|Floor|done', 'Kitchen|Backsplash|no']],
  ['Kitchen floor is tiled, needs grout.', ['Kitchen|Floor|tiled']],
  ['Master bath, the walls are tiled, the floor is half done, shower floor is prepped.', ['Master bathroom|Walls|tiled', 'Master bathroom|Floor|half', 'Master bathroom|Shower floor|prep']],
  ['Master bathroom, the floor and the walls are done.', ['Master bathroom|Floor+Walls|done']],
  ['Laundry room done.', ['Laundry room|Floor|done']],
  ['The laundry isn’t done.', ['Laundry room|Floor|no']],
  ['In the den the floor is done.', []],
  ['Kitchen. The cabinets are done.', []],
  ['Family room floor is done. The den, the floor is not done.', ['Family room|Floor|done']],
  ['Hallway, they started the floor.', ['Hallway|Floor|started']],
  ['Good morning, okay, so we are here at the job.', []],
]
for (const [t, w] of T) is(t, P(t), w)
/* the AI missed the floor and had the border backwards */
const lines = linesOf([{ from: 0, to: 6, text: 'Okay, family room.' }, { from: 6, to: 12, text: 'See, the floor was done but the border wasn’t done.' }, { from: 12, to: 20, text: 'Top bathroom is all done. The den floor is done.' }])
const w1 = cleanWalk({ rooms: [{ room: 'Family Room', say: 'Border is done.', lines: [1, 2], areas: [{ n: 2, step: 'done' }] }, { room: 'den', say: 'Floor is done.', lines: [4], areas: [] }], unsure: [4] }, spots, lines)
is('put right', w1.rooms.map((r) => [r.room, r.ours, r.areas.map((a) => a.key.split('::')[1] + ' ' + a.step).join(', ')]), [['Family room', true, 'Floor border no, Floor done'], ['Den', false, ''], ['Top bathroom', true, 'Floor done, Walls done, Shower floor done, Shower walls done, Niche done, Saddle done']])
is('a line that has its room isn’t asked again', w1.unsure, [])
is('his words for the one put back', w1.rooms[2].say, 'Top bathroom is all done.')
const blob = (n) => ({ size: n })
const st = stillsFor(w1.rooms, lines, [{ at: 1, blob: blob(50) }, { at: 7, blob: blob(90) }, { at: 9, blob: blob(70) }, { at: 13, blob: blob(60) }, { at: 15, blob: blob(80) }, { at: 18, blob: blob(85) }])
is('a picture each, never the same', st.map((x) => x?.at), [7, 18, 13].map((x, i) => (i === 2 ? st[2]?.at : x)))
is('three different', new Set(st.map((x) => x?.at)).size, 3)
is('the AI is asked room by room, his lines numbered', [/Family room\n  1\. Floor: not started\n  2\. Floor border: not started/.test(walkPrompt('530 Mark', spots.slice(0, 4), lines)), /\[2\] See, the floor was done but the border wasn’t done\./.test(walkPrompt('530 Mark', spots.slice(0, 4), lines))], [true, true])
}

/* ---- the end of the day: one page, every job on it with its whole videos */
{
process.env.LIST_LINK_SECRET = 'made-up'
const kept = new Map(), rec = {
  jobs: { a1: { id: 'a1', name: '118 Park', address: '118 Park Ave, Brooklyn NY', pct: 51 }, a2: { id: 'a2', name: 'Oak <b>Hill</b>', address: 'Address to confirm' }, a3: { id: 'a3', name: 'Not that day' } },
  rooms: { a1: [{ name: 'Family room', surfaces: [{ name: 'Floor' }, { name: 'Floor border' }] }, { name: 'Den', surfaces: [{ name: 'Floor' }] }] },
  diary: { a1: [{ id: 'd1', date: 'Dec 28', who: 'leo', rooms: [{ room: 'Family room', say: 'Floor is done. The border isn’t done yet.', items: [], media: [{ id: 'm1', kind: 'photo', label: 'x', url: '', fileId: 'f1' }, { id: 'm2', kind: 'video', label: 'x', url: '', fileId: 'f2' }] }, { room: 'Den', items: [{ surface: 'Floor', to: 100 }], media: [] }], note: 'Need the saddle.' }, { id: 'd0', date: 'Dec 27', who: 'leo', rooms: [{ room: 'Den', say: 'The day before.', items: [], media: [] }] }], a2: [{ id: 'd2', date: 'Dec 28', who: 'alex', rooms: [{ room: 'The job', items: [], media: [{ id: 'm3', kind: 'video', label: 'x', url: '', fileId: 'f3' }] }], shortage: true }] },
  files: { f1: { id: 'f1', path: 'p/1.jpg', thumb: 'data:image/jpeg;base64,AA' }, f2: { id: 'f2', path: 'p/2.mp4', thumb: 'data:image/jpeg;base64,BB' } },
}
globalThis.__db = {
  from: () => { let c = ''; const q = { select: () => q, eq: (_k, v) => { c = v; return q }, in: async (_k, ids) => ({ data: ids.filter((i) => rec[c]?.[i]).map((i) => ({ id: i, data: rec[c][i] })) }) }; return q },
  storage: { from: () => ({ upload: async (at, blob) => { kept.set(at, await blob.text()); return {} }, download: async (at) => (kept.has(at) ? { data: new Blob([kept.get(at)]) } : { error: { message: 'none' } }), createSignedUrls: async (paths) => ({ data: paths.map((p) => ({ path: p, signedUrl: `https://files.example/${p}?t=1` })) }) }) },
}
const V = await load('lib/visit.server.ts'), W = await load('lib/walink.ts'), M = await load('tileos/lib/daymail.ts')
const t = V.dayToken('2026-12-28')
is('its link: that day only, and only ours', [V.dayOfToken(t), V.dayOfToken(t.replace('28', '27')), V.dayOfToken(t.slice(0, -1) + (t.endsWith('A') ? 'B' : 'A')), V.visitOfToken(t), V.dayToken('nope')], ['2026-12-28', null, null, null, null])
is('on WhatsApp it’s a button', [W.pageOf(`https://cobblestone.lovable.app/v/${t}`)?.kind, W.pageOf(`https://cobblestone.lovable.app/v/${t}`)?.button, W.splitPage(`Hi David, here are today’s 2 jobs: a and b. Open it to see what got done: https://cobblestone.lovable.app/v/${t}`).words], ['jobs', 'See the jobs', 'Hi David, here are today’s 2 jobs: a and b. Open it to see what got done.'])
is('never sent: it says so', (await V.visitPage(t)).status, 404)
await V.saveDay('2026-12-28', ['a1'], 'Yanky'); await V.saveDay('2026-12-28', ['a2'], 'Yanky')
const r = await V.visitPage(t), h = await r.text(), n = (x) => h.split(x).length - 1
is('sent twice: both jobs on the one page, in order', [r.status, n('<section class="j"'), h.indexOf('118 Park') < h.indexOf('Oak'), h.includes('Monday, December 28'), h.includes('2 jobs, from Yanky')], [200, 2, true, true, true])
is('the whole video, with its picture', [n('<video '), h.includes('src="https://files.example/p/2.mp4?t=1"'), h.includes('poster="data:image/jpeg;base64,BB"')], [1, true, true])
is('a room at a time: what he said, and what he only tapped', [h.includes('Floor is done. The border isn’t done yet.'), /<b>Den<\/b><p>Floor [^<]*done\.<\/p>/i.test(h), h.includes('Need the saddle.'), h.includes('The day before')], [true, true, true, false])
is('one still going up says so', h.includes('The video is on its way up'), true)
is('nothing in a name can break the page', [h.includes('Oak <b>'), h.includes('Oak &lt;b&gt;Hill'), h.includes('to confirm'), /<script/i.test(h)], [false, true, false, false])
is('kept out of search', [r.headers.get('x-robots-tag'), r.headers.get('cache-control')], ['noindex', 'no-store'])
const J = (site, o = {}) => ({ site, pct: 40, words: '', notes: [], issues: [], pics: [], videos: 1, photos: 0, rooms: [{ room: 'Den', say: 'Floor is done.' }], ...o })
const three = M.dayMailCompose([J('A'), J('B'), J('C')], { day: 'Mon, Dec 28', link: 'https://x.example/v/1', first: 'David', from: 'Yanky' }), one = M.dayMailCompose([J('A', { videos: 0 })], { day: 'Mon, Dec 28', first: 'David' }), late = M.dayMailCompose([J('A'), J('B')], { day: 'Mon, Dec 28', first: 'David', past: true })
is('the email’s subjects', [three.subject, one.subject, late.subject], ['Today’s 3 jobs, Mon, Dec 28', 'A, Mon, Dec 28', '2 jobs, Mon, Dec 28'])
is('and what it opens with', [three, one, late].map((m) => m.text.split('\n').slice(0, 3).join('|')), ['Hi David,||Here are today’s 3 jobs: the videos, and what got done in each room.', 'Hi David,||Here is today’s job: what got done in each room.', 'Hi David,||Here are the 2 jobs from Mon, Dec 28: the videos, and what got done in each room.'])
is('one button to all of it', [three.html.split('See the jobs and the videos').length - 1, one.html.includes('See the jobs')], [1, false])
/* the evening's email: he sent the day by hand, it stays home */
const DM = await load('lib/daymail.server.ts')
is('there is an evening email to skip', typeof DM.dayMailNow, 'function')
}

/* ---- Undo takes back its own change, and only that one */
{
const { undone } = await load('tileos/lib/undo.ts')
const a = { tasks: [{ id: 1, t: 'one', s: 'now' }, { id: 2, t: 'two' }], jobs: { x: { id: 'x', pct: 10 }, y: { id: 'y', pct: 5 } }, words: ['p', 'q'] }
/* he checks one off, adds another, takes the second away */
const b = { ...a, tasks: [{ id: 3, t: 'new' }, { ...a.tasks[0], s: 'done' }], jobs: { ...a.jobs, x: { ...a.jobs.x, pct: 50 } }, words: [...a.words, 'r'] }
/* then a video goes up and a message comes in by themselves */
const c = { ...b, tasks: [b.tasks[0], { ...b.tasks[1], note: 'came in' }, { id: 9, t: 'came in too' }], jobs: { ...b.jobs, y: { ...b.jobs.y, file: 'f1' }, z: { id: 'z' } }, words: [...b.words, 's'] }
is('his change is back the way it was, what came in since stays', undone(a, b, c), { tasks: [{ id: 1, t: 'one', s: 'now', note: 'came in' }, { id: 2, t: 'two' }, { id: 9, t: 'came in too' }], jobs: { x: { id: 'x', pct: 10 }, y: { id: 'y', pct: 5, file: 'f1' }, z: { id: 'z' } }, words: ['p', 'q', 's'] })
is('nothing came in: exactly the way it was', undone(a, b, b) === a, true)
is('it touched nothing there: left alone', undone(a, a, c) === c, true)
}

/* ---- a video cut off in the middle goes on from where it was, even after the app was closed */
{
const { upInParts, upFile, PART } = await load('tileos/lib/upparts.ts')
const size = PART * 3 + 500, film = new Blob([new Uint8Array(size)], { type: 'video/mp4' })
let have = -1, posts = 0, parts = [], down = false
const res = (status, h = {}) => ({ status, ok: status < 300, headers: { get: (k) => h[k] ?? null }, text: async () => '' })
const net = { url: 'https://store.example', token: async () => 't', wait: async () => {}, fetch: async (_u, o) => {
  if (down) throw new Error('no signal')
  if (o.method === 'POST') { posts++; if (have >= size) return res(409); have = 0; return res(201, { Location: '/storage/v1/upload/resumable/abc' }) }
  if (o.method === 'HEAD') return have < 0 ? res(404) : res(200, { 'Upload-Offset': String(have) })
  const from = Number(o.headers['Upload-Offset']); if (from !== have) return res(409); have += o.body.size; parts.push(o.body.size); if (parts.length === 2) down = true; return res(204, { 'Upload-Offset': String(have) })
} }
let kept, seen = []
const up = (keep) => upFile({ net, bucket: 'b', path: 'p/f.mp4', file: film, onPct: (n) => seen.push(n), keep, capOff: async () => false, plain: async () => ({ message: down ? 'no signal' : 'Duplicate', status: down ? undefined : 409 }) })
is('the signal is gone after two parts', await up({ set: (x) => { kept = x } }).then(() => 'up', () => 'not up'), 'not up')
is('where it was going is kept', kept, 'https://store.example/storage/v1/upload/resumable/abc')
down = false; seen = []
await up({ at: kept, set: () => { throw new Error('made again') } })
is('the next day the app is open: only the rest goes, nothing twice', [have === size, posts, parts.length, seen[0]], [true, 1, 4, Math.round((PART * 2 / size) * 100)])
is('all of it is there and the app never heard: that counts', await up({ set: () => {} }).then(() => 'up', (e) => e.message), 'up')
}
console.log(`${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0)
