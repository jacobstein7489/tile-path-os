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
const r2 = B.bulkApply(rows, 'floors', 'less', 30); is('30 SF off the floors, shared by size', [r2.rows[0].n, r2.rows[5].n, r2.off, r2.after - r2.before], [80, 40, 30, -180])
const r3 = B.bulkApply(rows, 'floors', 'less', 500); is('never less than none', [r3.rows[0].n ?? 0, r3.rows[5].n ?? 0, r3.off], [0, 0, 150])
const r4 = B.bulkApply(rows, 'all', 'percent', -10); is('10% off all of it', [r4.rows[0].rate, r4.rows[0].amount, r4.rows[4].amount], [5.4, 540, 180])
const r5 = B.bulkApply(rows, 'room:Laundry', 'percent', 20); is('one area up 20%', [r5.hit, r5.after - r5.before], [[5], 60])
is('each kind of work to pick, with how much of it', B.bulkGroups(rows).slice(0, 4).map((g) => [g.label, g.lines, g.sf, g.unit]), [['Everything', 7, 400, 'SF'], ['All floors', 2, 150, 'SF'], ['All walls', 1, 200, 'SF'], ['Floor Tile Install', 2, 150, 'SF']])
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
is('his page: whose, how much, one button', [/Leo’s pay · PO-9/.test(page), /Approve and send to Leo/.test(page), (page.match(/name="k" value="\d+"/g) || []).length], [true, true, 140])
is('a link someone made up opens nothing', (await K.openedPage(tok.slice(0, -2) + 'xx', {}, io)).status, 404)
const pay = [...f.pay]; pay[0] = '100'
const res = await K.openedAnswer(tok, { do: 'send', v: stamp(many), ...f, pay }, io); is('approved', res.status, 303)
is('it’s sent, all of its lines, with what he changed', [db.get('ipos/PO-9').data.status, db.get('ipos/PO-9').data.lines.length, db.get('ipos/PO-9').data.lines[0].amount, sent.length, db.get('ipos/PO-9').data.check.changed.length], ['Sent', 140, 100, 1, 1])
await K.openedAnswer(tok, { do: 'send', v: stamp(many), ...f }, io); is('tapped twice: sent once', sent.length, 1)
fresh(); is('the office changed it meanwhile: shown again', (await K.openedAnswer(tok, { do: 'send', v: 'old', ...f }, io)).headers.get('location').endsWith('?changed=1'), true)
fresh(); await K.openedAnswer(tok, { do: 'back', v: stamp(many), ...f, note: 'Too high' }, io); is('sent back with his note', [db.get('ipos/PO-9').data.status, db.get('ipos/PO-9').data.check.ok, db.get('ipos/PO-9').data.check.note, sent.length], ['Draft', false, 'Too high', 0])
/* ---- the emails */
const M = await load('lib/mailkit.ts')
const html = M.briefMail({ first: 'David', say: 'Open it <now>', job: 'A & B', total: '$1', sub: '2 lines', link: 'https://x/p/1', button: 'Open the PO', from: 'Yanky' })
is('one button, one link, nothing unescaped', [(html.match(/<a /g) || []).length, /<now>/.test(html), /A &amp; B/.test(html), /logo-email-white\.png/.test(html)], [1, false, true, true])
is('the company’s own logo is never on the green', [/logo-email-white/.test(M.mailFrame('x', { logo: 'v1' })), /api\/logo\?v=v1/.test(M.mailFrame('x', { logo: 'v1' }))], [false, true])
is('how big a job is', [M.sizeOf(many), M.sizeOf([{ room: 'A' }]), M.sizeOf([])], ['140 areas, 140 lines', '1 line', ''])
console.log(`${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0)
