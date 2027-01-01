/* the parts with no screen: many at once, the price used most, the pages' answers, who a PO reaches. node checks/unit.mjs (APP set) */
import { createRequire } from 'node:module'; import path from 'node:path'; import fs from 'node:fs'; import { pathToFileURL } from 'node:url'
const APP = process.env.APP || '/home/claude/tile-path-os', req = createRequire(APP + '/package.json'), esbuild = req('esbuild')
let ok = 0, bad = 0
const is = (w, g, x = true) => { const good = typeof x === 'function' ? x(g) : JSON.stringify(g) === JSON.stringify(x); if (good) ok++; else { bad++; console.log('✗', w, '\n   got ', JSON.stringify(g), '\n   want', typeof x === 'function' ? '(a rule)' : JSON.stringify(x)) } }
async function load(entry, fresh = '') {
  const out = `/tmp/unit-${path.basename(entry).replace(/\W/g, '')}-${process.pid}.mjs`
  await esbuild.build({ entryPoints: [path.join(APP, 'src', entry)], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', define: { 'import.meta.env.DEV': 'false', 'import.meta.env': '{}', __BUILT__: '""' }, jsx: 'automatic', loader: { '.svg': 'text', '.png': 'dataurl' }, nodePaths: [APP + '/node_modules'],
    plugins: [{ name: 'app', setup(b) { b.onResolve({ filter: /^@\/integrations\/supabase\/client(\.server)?$/ }, () => ({ path: 'db', namespace: 'stub' })); b.onResolve({ filter: /^@tanstack\/react-start/ }, () => ({ path: 'start', namespace: 'stub' }))
      b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ contents: a.path === 'db' ? 'export const supabaseAdmin = globalThis.__db; export const supabase = globalThis.__db' : 'const f = () => { const o = () => {}; o.middleware = () => o; o.validator = () => o; o.inputValidator = () => o; o.handler = () => o; return o }; export const createServerFn = f, createMiddleware = () => { const m = { server: () => m, client: () => m, middleware: () => m }; return m }, getRequest = () => null', loader: 'js' }))
      b.onResolve({ filter: /^@\// }, (a) => { const p = path.join(APP, 'src', a.path.slice(2)); for (const e of ['', '.ts', '.tsx', '/index.ts', '/index.tsx']) if (fs.existsSync(p + e) && fs.statSync(p + e).isFile()) return { path: p + e } }) } }],
    banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" } })
  const m = await import(pathToFileURL(out).href + (fresh ? `?${fresh}` : '')); fs.unlinkSync(out); return m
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
const inbox = [note('a', 'Done · Needs self level · Yakov', { for: ['ys'] }), note('b', 'Yakov sent the daily update · 118 Park'), note('c', 'New from Yakov: Call the plumber', { for: ['ys'] }), note('d', 'Leo turned down PO-1053. Price too low', { kind: 'money', open: { t: 'ipo', id: 'PO-1053' } }), note('e', '47 Sample St · estimate #2065 was changed in QuickBooks'), note('f', 'Crews tomorrow, from Yakov: 118 Park 3 · 3 people')]
is('the Inbox: only what someone sent him, and an answer on a PO', got('ys', [], 900, { notices: inbox, part: 'timed' }).map((m) => m.title), ['Yakov: Call the plumber', 'New for you'])
is('the site manager: not the PO', got('yakov', [], 900, { notices: inbox.slice(3), part: 'timed' }).length, 0)
const pile = [...Array.from({ length: 6 }, (_, i) => task('t' + i, 'ys', 'Today')), ...Array.from({ length: 50 }, (_, i) => task('l' + i, 'ys', 'Dec 10')), ...Array.from({ length: 9 }, (_, i) => task('y' + i, 'yakov', 'Dec 10'))]
const am = got('ys', pile, 460, { part: 'digest', missed: 'Yakov didn’t send the crew list', meets: [{ id: 'm1', title: 'Job review', date: day, start: 15 * 60, people: ['ys'] }] })
is('the morning: how many, and the crew list that didn’t go out', am.map((m) => [m.title, m.body]), [['7 for today, 50 late', ''], ['Yakov didn’t send the crew list', '']])
is('1 PM: nothing', got('ys', pile.map((x) => ({ ...x, data: { ...x.data, urgent: true } })), 790, { part: 'digest' }), [])
is('5:30: only whoever is out at the jobs', [got('ys', pile, 1052, { part: 'digest' }).length, got('yakov', [task('q', 'yakov', 'Today')], 1052, { part: 'digest' }).map((m) => m.title)], [0, ['Did you do it? Thing q']])
is('a to-do at its time, a meeting soon', got('ys', [task('p', 'ys', 'Today', { at: '3 PM' })], 900, { part: 'timed', meets: [{ id: 'm1', title: 'Job review', date: day, start: 910, people: ['ys'] }] }).map((m) => [m.title, m.body]), [['Thing p', ''], ['3:10 PM Job review', '']])
is('the crew list wasn’t sent: whoever sends it, and the admin', ['yakov', 'ys', 'office'].map((w) => Ph.crewMissed(w, now(460), { rules: {}, jobs: { a: { stage: 'installation' } }, roleOf: base.roleOf, nameOf: base.nameOf, people: ['ys', 'yakov', 'office'] })), ['Send today’s crew list', 'Yakov didn’t send the crew list', undefined])
/* ---- (Dec 30, 20:32: "show us that and the address… the same with whatever") what it is, the address under it, nothing else */
{ const W = await load('lib/pushwords.ts')
  is('a job’s name, written like an address', ['48 Harbor ct', '119 PARK PLACE', '4 Oak PL', 'JCC gym', 'JCC', '9 elm st, Lakewood, NJ', '5 Main St, Norwalk, CT', 'W 5TH ST', 'Green Tree phase 2', 'house of tile', ''].map(W.place), ['48 Harbor Ct', '119 Park Place', '4 Oak Pl', 'JCC Gym', 'JCC', '9 Elm St, Lakewood, NJ', '5 Main St, Norwalk, CT', 'W 5th St', 'Green Tree Phase 2', 'House of Tile', ''])
  is('a person’s name', ['leo', 'LEO', 'the office', 'McCoy', 'Jose (Jersey)', 'JD', undefined].map(W.person), ['Leo', 'Leo', 'The office', 'McCoy', 'Jose (Jersey)', 'JD', ''])
  is('the job is said once', ['Bring to 48 Harbor: Tile', 'Call the GC — 48 Harbor', 'Meet the GC at 48 Harbor', '48 Harbor'].map((x) => W.bare(x, '48 Harbor')), ['Bring Tile', 'Call the GC', 'Meet the GC', '48 Harbor'])
  is('more words than the top line holds: the address on top, all of them under it. No address: what kind it is', [W.say('Call the store about the missing bullnose', '48 Harbor ct'), W.say('Call the store about the missing bullnose'), W.say('Go to 48 Harbor and measure', '48 Harbor')], [{ title: '48 Harbor Ct', body: 'Call the store about the missing bullnose' }, { title: 'To do', body: 'Call the store about the missing bullnose' }, { title: 'Go to 48 Harbor and measure', body: '' }])
  const long = W.fit(`“${'word '.repeat(80)}”`); is('what someone wrote: whole words, closed', [long.length <= 122, /word\.\.\.”$/.test(long), W.fit('Too far')], [true, true, 'Too far'])
  const jobs = { a: '48 Harbor ct', b: '119 PARK PLACE' }, jn = (id) => jobs[id] || '', two = (l) => l.map((m) => [m.title, m.body]), said = (who, tasks, min, o = {}) => two(Ph.dueFor(who, tasks, o.meets || [], jn, now(min), { ...base, part: 'timed', ...o }))
  is('a to-do at its time, in its fewest words; one being waited on: what to ask', said('ys', [task('p', 'ys', 'Today', { at: '5 PM', jobId: 'b', title: 'Call the store about the missing bullnose', short: 'Call the store' }), task('w', 'ys', undefined, { state: 'waiting', followUp: 'Today', check: 'Did the tile come in?', at: '5 PM', jobId: 'a' })], 1020), [['Call the store', '119 Park Place'], ['Did the tile come in?', '48 Harbor Ct']])
  const meet = { id: 'm', jobId: 'b', kind: 'walkthrough', title: 'Walkthrough', date: day, start: 600, dur: 60, people: ['yakov'] }; is('a visit: when, what, where; after it: did it happen', [said('yakov', [], 545, { meets: [meet] }), said('yakov', [], 700, { meets: [meet] })], [[['10 AM Walkthrough', '119 Park Place']], [['Did it happen? Walkthrough', '119 Park Place']]])
  const at36 = (base.nowMs - 60e3).toString(36), nudge = (id) => task(id, 'yakov', 'Today', { title: 'Measure the niche', jobId: 'a', nudge: { by: 'ys', at: at36 } })
  is('reminded: by whom and of what, or how many', [said('yakov', [nudge('1')], 900), said('yakov', [nudge('1'), nudge('2')], 900)], [[['Yanky: Measure the niche', '48 Harbor Ct']], [['Yanky reminded you: 2 to-dos', '']]])
  const morning = (who, tasks, o = {}) => two(Ph.dueFor(who, tasks, o.meets || [], jn, now(460), { ...base, part: 'digest', ...o })); is('the morning: his day, and the crew list by itself; nothing to say: nothing', [morning('yakov', [task('q', 'yakov', 'Today')], { missed: 'Send today’s crew list' }), morning('ys', [task('q', 'ys', 'Today')]), morning('ys', [], { missed: 'Yakov didn’t send the crew list' }), morning('ys', [])], [[['1 for today', ''], ['Send today’s crew list', '']], [['1 for today', '']], [['Yakov didn’t send the crew list', '']], []])
  is('5:30: one, or how many', [[task('1', 'yakov', 'Today', { jobId: 'a' })], [task('1', 'yakov', 'Today', { jobId: 'a' }), task('2', 'yakov', 'Today'), task('3', 'yakov', 'Today')]].map((l) => two(Ph.dueFor('yakov', l, [], jn, now(1052), { ...base, part: 'digest' }))), [[['Did you do it? Thing 1', '48 Harbor Ct']], [['3 left from today', '']]])
  const J = Object.fromEntries(Array.from({ length: 12 }, (_, i) => ['j' + i, { name: '119 PARK PLACE', stage: 'installation' }])), daily = (jobs) => two([Ph.dailyDueFor('yakov', now(1020), { rules: {}, jobs, bookings: [], roleOf: base.roleOf, sent: () => false })])[0]
  is('the crew list and the daily updates', [two([Ph.crewDue('yakov', now(1080), { rules: {}, jobs: Object.values(J), roleOf: base.roleOf })])[0], daily(J), daily({ j0: J.j0 })], [['Send tomorrow’s crew list', ''], ['Send the daily updates', ''], ['Send the daily update', '119 Park Place']])
  const inb = (l, tasks = []) => said('ys', tasks, 900, { notices: l, reach: () => true })
  is('what’s in the Inbox: who, what, where', inb([note('a', 'New from Yakov: Order thinset', { jobId: 'b' }), note('b', 'New from Yakov: 3 to-dos at 119 PARK PLACE', { jobId: 'b' }), note('c', 'Urgent from Yakov: Water is off', { jobId: 'b' }), note('d', 'Note from Yakov: Fix the niche · Waiting for the painter till Monday', { jobId: 'b' }), note('e', 'Yakov reminded you: Send the bill · 119 PARK PLACE', { jobId: 'b' }), note('f', 'Yakov needs 4 bags at 119 PARK PLACE · by Fri', { for: ['ys'] }), note('g', 'Hudy sent you a list: 3 to do today'), note('h', 'x', { jobId: 'a', answer: { head: 'David sent Leo his PO', more: '“Walls are too high”' }, open: { t: 'ipo', id: '1' } })]),
    [['Yakov: Order thinset', '119 Park Place'], ['Yakov gave you 3 to-dos', '119 Park Place'], ['Urgent: Water is off', '119 Park Place'], ['119 Park Place', 'Yakov: Waiting for the painter till Monday'], ['Yakov: Send the bill', '119 Park Place'], ['Yakov needs 4 bags', '119 Park Place'], ['Hudy sent you a list', ''], ['David sent Leo his PO', '48 Harbor Ct']])
  is('a long to-do he was given: its short words', inb([note('a', 'New from Yakov: Call the store about the missing bullnose', { jobId: 'b', open: { t: 'task', id: 'x' } })], [task('x', 'ys', undefined, { title: 'Call the store about the missing bullnose', short: 'Call the store' })]), [['Yakov: Call the store', '119 Park Place']])
  is('a WhatsApp: who wrote it, by the name we know, and his words. One we sent never comes back', inb([note('a', 'x', { wa: { whose: 'ys', name: 'sam', known: 'Sam Builder', body: 'When are you coming: Sunday or Monday?' } }), note('b', 'x', { wa: { whose: 'ys', name: 'sam', body: 'Ok' } }), note('c', 'Yanky: Hi David, we have an update for you', { wa: { echo: true, by: 'ys', body: 'Hi David' } })]), [['Sam Builder', 'When are you coming: Sunday or Monday?'], ['Sam', 'Ok']]) }
/* ---- (Dec 30, 20:34: "marble we pay more, so I do need it to show that… The rest of the stuff is probably not relevant… or a design, or important comments") */
{ const M = await load('lib/memo.ts'), says = (n, i, twin) => M.memoSays(n, i, twin), F = 'Floor Tile Install', W = 'Wall Tile Install'
  is('marble, however it’s written', [['Install Floor Tile MARBLE', F], ['Marble floor tile installation', F], ['MARBLE', W], ['Floor tile installation - marble, herringbone', F], ['Install Floor Tile\nMarble mosaic 1x1 hex', F], ['Install Calacatta slab on shower walls', W], ['Install marble saddle', 'Saddle Install'], ['Marble border around room framing mosaic', 'Border Floor']].map((x) => says(...x)), ['Marble', 'Marble', 'Marble', 'Marble, herringbone', 'Marble mosaic 1×1 hex', 'Calacatta slab on shower walls', 'Marble', 'Marble border around room framing mosaic'])
  is('a design, and what he typed in capitals over QuickBooks’ words', [['Install Floor Tile FT02 4X4" CEMENT', F], ['Install Wall Tile WT05 3X9" BRICKED', W], ['Install Wall Tile 4x12 vertical stacked', W], ['Prep wall with skim coat for SUBWAY TILE', 'Skim coat'], ['Install Wall Tile 18X48 TUB BACK WALL', W]].map((x) => says(...x)), ['4×4" cement', '3×9" bricked', '4×12 vertical stacked', 'Subway tile', '18×48 tub back wall'])
  is('a comment', [['Cover Floor with Ram Board (OPTIONAL)', 'Cover Floors'], ['Install wall tile. Customer wants it stacked', W], ['Skim coat walls. Walls are very uneven', 'Skim coat'], ['Install Floor Tile - no grout', F]].map((x) => says(...x)), ['Optional', 'Customer wants it stacked', 'Walls are very uneven', 'No grout'])
  is('the rest: nothing', [['Install Floor Tile 24X24', F], ['Install shower floor with 254 (15sf)', 'Shower Floor'], ['Install Large Wall Tile 24X24', 'Lg Wall Tile Install'], ['Install tiles at niche', 'Niche Install'], ['Price includes thinset and grout', F], ['Install Floor Tile, tile supplied by others', F], ['TILE TUB PLATFORM AND FACE', 'Tub platform'], [undefined, F]].map((x) => says(...x)), ['', '', '', '', '', '', '', ''])
  is('a big tile is harder; a line for whatever’s typed on it says all of it', [says('Install Floor Tile 24X48', F), says('Remove old vanity top and patch wall', 'Misc')], ['24×48', 'Remove old vanity top and patch wall'])
  is('the same work twice in a room: what tells them apart', [says('Install Wall Tile 12X24', W, true), says('Install wall tile 12x24 rest of walls', W, true), says('Install wall tile 12x24 rest of walls', W)], ['12×24', '12×24 rest of walls', ''])
  is('never what the customer pays', [M.memoAll('Waterproof floors, 6" on dry walls,, to ceiling OPTIONAL @ 95 PER BATHROOM', 'Waterproofing'), M.noPrice('Install niche - $250 each'), says('Install metal edge (OPTIONAL) @ 95 PER BATHROOM', 'Metal Edge Install')], ['Waterproof floors, 6" on dry walls, to ceiling optional', 'Install niche', 'Optional'])
  is('all of it, but the work said twice (the installer’s page)', [M.memoAll('Install Floor Tile FT02 24X24', F), M.memoAll('Install Floor Tile', F), M.memoAll('Includes Shower Floor, Niche', 'Bathroom')], ['FT02 24×24', '', 'Includes Shower Floor, Niche'])
  is('the memo on the whole estimate, or a line of words: only what matters', ['Thank you for your business', 'NOTE: PRICE INCLUDES LABOR ONLY', 'Grout to be selected by client', 'Master bath floor is marble. 50% deposit, balance when done', 'Client wants epoxy grout in the showers', '12 Stone St, Lakewood', 'Marble Hill Builders'].map(M.asideSays), ['', '', '', 'Master bath floor is marble', 'Client wants epoxy grout in the showers', '', ''])
  is('stone stands out, a tile that looks like it doesn’t', [M.stoneIn('Install Floor Tile MARBLE'), M.stoneIn('marble look porcelain'), M.stoneIn('Carrara 12x12'), M.stoneIn('Travertine pavers'), M.pieces('Marble border, marble look').filter((x) => x.stone).map((x) => x.t)], ['Marble', '', 'Marble', 'Travertine', ['Marble']])
  is('“MARBLE” right under a room’s name isn’t a room', ['MARBLE', 'MARBLE HERRINGBONE', '24X48 MARBLE', 'MASTER BATHROOM MARBLE', 'STONE STEPS', 'LAUNDRY', '2ND FLOOR'].map(M.onlySays), [true, true, true, false, false, false, false])
  /* many at once: the marble by itself */
  const B = await load('tileos/features/pobulk.ts'), rows = [{ item: F, itemId: 'f', n: 100, qty: '100 SF', rate: 6, amount: 600, note: 'Install Floor Tile MARBLE' }, { item: F, itemId: 'f', n: 50, qty: '50 SF', rate: 6, amount: 300 }, { item: W, itemId: 'w', n: 80, qty: '80 SF', rate: 8, amount: 640, about: 'Marble' }, { item: 'Niche Install', itemId: 'n', n: 1, qty: '1', amount: 90, about: 'Marble' }], d = B.bulkApply(rows, 'stone:Marble', 'rate', 10)
  is('marble is one of the kinds to change at once', [B.bulkGroups(rows).slice(0, 2).map((g) => [g.what, g.label, g.lines, g.sf]), d.hit, d.after], [[['all', 'Everything', 4, 230], ['stone:Marble', 'Marble', 2, 180]], [0, 2], 2190]); is('no marble, or nothing but: not offered', [B.bulkGroups(rows.slice(1, 2)).some((g) => /^stone/.test(g.what)), B.bulkGroups(rows.slice(0, 1)).some((g) => /^stone/.test(g.what))], [false, false]) }
/* ---- the phone itself (public/sw.js), a made-up one of each kind */
{ const vm = await import('node:vm'), fs = await import('node:fs'), code = fs.readFileSync(`${process.env.APP}/public/sw.js`, 'utf8')
  const phone = async (ua, msgs, old = []) => { const on = {}, list = [...old]; const wrap = (n) => Object.assign(n, { close() { const i = list.indexOf(n); if (i >= 0) list.splice(i, 1) } }); old.forEach(wrap)
    const self = { location: { href: 'https://x/sw.js?v=1', origin: 'https://x' }, navigator: { userAgent: ua }, addEventListener: (k, f) => { on[k] = f }, skipWaiting() {}, clients: { matchAll: async () => [], claim: async () => {} }, registration: { getNotifications: async () => [...list], showNotification: async (title, o) => { list.push(wrap({ title, body: o.body, tag: o.tag, data: o.data })) } } }
    vm.runInNewContext(code, { self, navigator: self.navigator, URL, caches: {}, fetch: async () => ({}), Date, setTimeout, console })
    for (const m of msgs) { let wait; on.push({ data: { json: () => m }, waitUntil: (p) => { wait = p } }); await wait } return list.map((n) => [n.title, n.body]) }
  const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148', PC = 'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Safari/537.36', chat = (t) => ({ title: '4 Sample', body: `Yakov: ${t}`, tag: t, group: 'chat:a', line: `Yakov: ${t}` })
  is('an iPhone: each one by itself, only what’s new in it', await phone(IOS, [chat('Wrong wall'), chat('Come see')]), [['4 Sample', 'Yakov: Wrong wall'], ['4 Sample', 'Yakov: Come see']])
  is('a computer: one, a line each', await phone(PC, [chat('Wrong wall'), chat('Come see')]), [['4 Sample', 'Yakov: Wrong wall\nYakov: Come see']])
  is('yesterday’s are gone once today’s come, on an iPhone too', await phone(IOS, [{ title: 'Call the store', body: '5 PM' }], [{ title: 'Old', body: '', data: { at: Date.now() - 864e5 } }, { title: 'This morning', body: '', data: { at: Date.now() } }]), [['This morning', ''], ['Call the store', '5 PM']]) }
/* ---- the installer's own page: what's done leaves the list, "2 done" at the job's end */
const Lp = await load('lib/listpage.ts'), fx = (id, text, x = {}) => ({ id, text, media: [], ...x })
const lpage = Lp.renderList({ name: 'Leo', media: () => undefined, po: () => undefined, work: { left: 1, wait: [], soon: [], jobs: [{ id: 'm', name: '530 Mark', fix: [fx('a', 'Regrout the niche')], done: [fx('b', 'Clean the haze', { done: 'his', undo: true }), fx('c', 'Caulk the tub', { done: 'checked' })], todo: [], rooms: [], pos: [] }] } })
is('the installer’s page: done is folded, not crossed out', [/line-through/.test(lpage), /<details class="fo"><summary>.*2 done/.test(lpage), lpage.indexOf('Clean the haze') > lpage.indexOf('<details'), lpage.indexOf('Regrout the niche') < lpage.indexOf('<details'), /1 thing to fix at 530 Mark\./.test(lpage)], [false, true, true, true, true])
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
is('each kind of work to pick, with how much of it; one kind only says which', B.bulkGroups(rows).slice(0, 5).map((g) => [g.label, g.lines, g.sf, g.unit, g.only || '', !!g.under]), [['Everything', 7, 400, 'SF', '', false], ['All floor tile', 2, 150, 'SF', 'Floor Tile Install', false], ['All wall tile', 1, 200, 'SF', 'Wall Tile Install', false], ['Backsplash Install', 1, 30, 'SF', '', false], ['Floor Border', 1, 40, 'LF', '', false]])
{ const more = [...rows, L('Large Format Floor Install', 90, 'SF', 7, 'Den'), L('Floor Leveling', 300, 'SF', 2, 'Den'), L('Heated Floor Install', 60, 'SF', 4, 'Den')], g = B.bulkGroups(more)
  is('what All floor tile is made of is right under it, once', [g.slice(1, 4).map((x) => [x.label, x.lines, x.sf, !!x.under]), g.filter((x) => x.label === 'Floor Tile Install').length], [[['All floor tile', 3, 240, false], ['Floor Tile Install', 2, 150, true], ['Large Format Floor Install', 1, 90, true]], 1])
  is('leveling and heat under a floor are no floor tile', ['Floor Leveling', 'Heated Floor Install'].map((n) => !!g.find((x) => x.label === n)?.under), [false, false])
  is('where it starts: the floors, or all of it when there are none', [B.bulkStart(g, 'floors'), B.bulkStart(B.bulkGroups([rows[1]]), 'floors'), B.bulkStart(g), B.bulkStart(g, 'room:Den')], ['floors', 'all', 'floors', 'room:Den'])
  is('a percent off is written the way anyone would', B.bulkApply([L('Floor Tile Install', 27, 'SF', 6), L('Floor Tile Install', 148, 'SF', 6), L('Floor Tile Install', 2240, 'SF', 6)], 'floors', 'less', 5).rows.map((l) => l.qty), ['25.7 SF', '141 SF', '2,128 SF']) }
{ const D = await load('tileos/features/podraft.ts'), base = D.keyed([L('Floor Tile Install', 395, 'SF', 6), L('Wall Tile Install', 200, 'SF', 0), L('Niche Install', 2, '', 100)])
  is('what a line was', [D.wasOf(base[0], { ...base[0], n: 375, qty: '375 SF' }), D.wasOf(base[0], { ...base[0], rate: 5.5 }), D.wasOf({ ...base[0], rate: 5.5 }, { ...base[0], n: 300, rate: 5 }), D.wasOf(base[0], base[0]), D.wasOf(base[1], { ...base[1], rate: 8 }), D.wasOf(undefined, base[0])], ['Estimate 395 SF, 5% less', 'Was $6', 'Estimate 395 SF, 24% less · was $5.50', '', '', ''])
  const e = { off: ['gone'], set: { [base[0].k]: { n: 375 }, [base[2].k]: { item: 'Two niches', n: 3 } }, add: [{ k: 'n1', item: 'Extra' }], price: { philip: { [base[0].k]: { rate: 5.5 }, [base[1].k]: { rate: 8 }, n1: { pay: 50 } }, leo: { [base[0].k]: { rate: 7 } } } }
  is('all of it as it was: the estimate and his usual prices; what was named, added, taken off or never had a price stays', D.asItWas(e, base, 'philip'), { off: ['gone'], set: { [base[2].k]: { item: 'Two niches' } }, add: [{ k: 'n1', item: 'Extra' }], price: { philip: { [base[1].k]: { rate: 8 }, n1: { pay: 50 } }, leo: { [base[0].k]: { rate: 7 } } } }) }
is('the same area twice is one', B.areasOf([...rows, L('Saddle', 1, '', 50)]).map((a) => [a.key, a.lines.length]), [['Hall', 6], ['Laundry', 1], ['Kitchen', 1]])
/* ---- the lines of a big house on the page */
const P = await load('lib/poline.ts')
const many = Array.from({ length: 140 }, (_, i) => L('Floor Tile Install', 10 + i, 'SF', 6, `Room ${i}`)), f = { k: many.map((_, i) => String(i)), item: many.map((l) => l.item), qty: many.map((l) => String(l.n)), rate: many.map(() => '6'), pay: many.map((l) => String(l.amount)) }
is('140 lines approved: 140 lines sent', P.linesFrom(many, f).length, 140); is('nothing touched, nothing changed', P.changesOf(many, P.linesFrom(many, f)), [])
is('in another order (area by area): still the same', P.changesOf(many, P.linesFrom(many, Object.fromEntries(Object.entries(f).map(([k, v]) => [k, [...v].reverse()])))), [])
/* ---- (Dec 30, 18:55) what David changed in a whole house: each kind of change once */
{ const house = [L('Floor Tile Install', 27, 'SF', 4, 'POWDER BATH #1 (4x5)'), L('Floor Tile Install', 126, 'SF', 4, 'KITCHEN - PANTRY (35.75x18.25 +round14diameter160sf —25sf)'), L('Border Wall', 40, 'LF', 4, 'POWDER BATH #2 (4.75x5.5) tiled till 4\' in bath and vanity room'), L('Border Wall', 12, 'LF', 4, 'POWDER BATH #2 (4.75x5.5) tiled till 4\' in bath and vanity room'), L('Border Floor', 30, 'LF', 10, 'FOYER (20x19.75 +c9sf)'), L('Niche Install', 1, '', 100, 'POWDER BATH #1 (4x5)')]
  const at = (l, r) => ({ ...l, rate: r, amount: Math.round(l.n * r) }), next = [at(house[0], 5), at(house[1], 5), at(house[2], 5), at(house[3], 5), at(house[4], 5), house[5]], said = P.changesOf(house, next), rows = (x, ls = next) => P.briefOf(x, ls).map((b) => [b.what, b.from, b.to, b.at])
  is('five prices in the words they were kept in', said.length, 5)
  is('said once for each kind', rows(said), [['Floor Tile Install', '$4', '$5', '2 areas'], ['Border Wall', '$4', '$5', 'Powder bath #2'], ['Border Floor', '$10', '$5', 'Foyer']])
  is('and kept that way: read back, the same', rows(P.briefOf(P.diffOf(house, next), house).map((b) => b.words)), rows(said))
  is('what it came to before', [P.sumBefore(said, next), P.sumOf(house)], [P.sumOf(house), P.sumOf(house)])
  is('in one line', P.briefWords(said, next, 2), 'Floor Tile Install: $4 → $5, in 2 areas. Border Wall, Powder bath #2: $4 → $5, and 1 more')
  const less = [{ ...house[0], n: 25.7, qty: '25.7 SF', amount: 103 }, { ...house[1], n: 120, qty: '120 SF', amount: 480 }, ...house.slice(2, 5), { item: 'Heated mat', qty: '', amount: 200 }]
  is('square feet are added up; added, and taken off', rows(P.changesOf(house, less), less), [['Floor Tile Install', '153 SF', '145.7 SF', '2 areas'], ['Heated mat', undefined, 'Added, $200', ''], ['Niche Install', undefined, 'Taken off', 'Powder bath #1']])
  is('not known for sure: what it was isn’t said', P.sumBefore(P.changesOf(house, less), less) === undefined)
  is('nothing changed: nothing', [P.briefOf(undefined, house), P.briefWords([], house)], [[], '']) }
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
const io = { async read(c, id) { const d = db.get(c + '/' + id); return d ? { data: structuredClone(d.data), updated_at: d.at } : null }, async write(c, id, data, was) { const d = db.get(c + '/' + id); if (!d || d.at !== was) return false; db.set(c + '/' + id, { data: structuredClone(data), at: was + 1 }); return true }, async toCrew(p) { sent.push(p); return { did: ['WhatsApp'], bad: [], later: false } }, async tell(m) { pushed.push(m) }, now: () => new Date('2026-12-28T20:00:00Z') }
const fresh = (more = {}) => { db.clear(); sent.length = pushed.length = 0; db.set('ipos/PO-9', { at: 1, data: { id: 'PO-9', jobId: 'j', crew: 'leo', status: 'Draft', date: 'Dec 28', lines: many, changes: [], log: [], check: { who: 'David', from: 'Yanky', at: '2026-12-28T19:00:00Z', sold: 90000 }, ...more } }); db.set('jobs/j', { at: 1, data: { id: 'j', name: '48 Harbor Lane', address: '48 Harbor Lane, Lakewood' } }); db.set('team/leo', { at: 1, data: { key: 'leo', first: 'Leo', phone: '7325550100' } }) }
const tok = K.checkToken('PO-9'), stamp = (l) => P.stampOf(l)
fresh(); const page = await (await K.openedPage(tok, {}, io)).text()
is('his page: whose, how much, one button', [/Leo’s pay · PO-9/.test(page), /Approve and send<small>to Leo/.test(page), (page.match(/name="k" value="\d+"/g) || []).length], [true, true, 140])
is('a link someone made up opens nothing', (await K.openedPage(tok.slice(0, -2) + 'xx', {}, io)).status, 404)
const pay = [...f.pay]; pay[0] = '100'
const res = await K.openedAnswer(tok, { do: 'send', v: stamp(many), ...f, pay }, io); is('approved', res.status, 303)
is('it’s sent, all of its lines, with what he changed', [db.get('ipos/PO-9').data.status, db.get('ipos/PO-9').data.lines.length, db.get('ipos/PO-9').data.lines[0].amount, sent.length, db.get('ipos/PO-9').data.check.changed.length], ['Sent', 140, 100, 1, 1])
await K.openedAnswer(tok, { do: 'send', v: stamp(many), ...f }, io); is('tapped twice: sent once', sent.length, 1)
fresh(); is('the office changed it meanwhile: shown again', (await K.openedAnswer(tok, { do: 'send', v: 'old', ...f }, io)).headers.get('location').endsWith('?changed=1'), true)
fresh(); await K.openedAnswer(tok, { do: 'back', v: stamp(many), ...f, note: 'Too high' }, io); { const g = await (await K.openedPage(tok, {}, io)).text(); is('the link then: who has it, and the way on', [/David sent it back to Yanky\./.test(g), /Leo doesn’t have it yet\./.test(g), /href="\/\?open=%7B%22t%22%3A%22ipo%22%2C%22id%22%3A%22PO-9%22%7D#\/today"/.test(g), g.includes('Too high'), /name="do"/.test(g)], [true, true, true, true, false]) }
is('…and the office hears it, once', pushed.map((m) => [m.head, m.more, m.job, m.open]), [['David sent back Leo’s PO', '“Too high”', '48 Harbor Lane', { t: 'ipo', id: 'PO-9' }]])
is('sent back with his note', [db.get('ipos/PO-9').data.status, db.get('ipos/PO-9').data.check.ok, db.get('ipos/PO-9').data.check.note, sent.length], ['Draft', false, 'Too high', 0])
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
    const o = { gte: () => o, not: () => o, range: () => o, select: () => o, eq: (p, v) => { q.f.push((r) => dig(r, p) === v); return o }, like: (p, v) => { const re = new RegExp('^' + v.replace(/[.+]/g, '\\$&').replace(/%/g, '.*') + '$'); q.f.push((r) => re.test(String(dig(r, p) ?? ''))); return o }, in: (p, v) => { q.f.push((r) => v.includes(dig(r, p))); return o }, order: () => o, limit: (n) => { q.n = n; return o }, upsert: (v, x) => { q.op = 'upsert'; q.v = v; q.o = x; return o }, insert: (v) => { q.op = 'upsert'; q.v = v; return o }, update: (v) => { q.op = 'update'; q.v = v; return o }, delete: () => { q.op = 'delete'; return o }, maybeSingle: async () => { const r = run(); return { data: r.data?.[0] ?? null, error: null } }, then: (a, b) => Promise.resolve(run()).then(a, b) }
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
/* ---- (Dec 29, 16:34) a job's chat: on the server, which job it goes in, whose phone buzzes; and what a download is called */
{
  const keepFetch = globalThis.fetch, dig = (r, p) => p.split(/->>?/).reduce((o, k) => (o == null ? o : o[k]), r)
  const rows = [], put = (collection, id, data, updated_at = new Date().toISOString()) => { const at = rows.find((r) => r.table === 'tileos_records' && r.collection === collection && r.id === id); if (at) Object.assign(at, { data, updated_at }); else rows.push({ table: 'tileos_records', collection, id, data, updated_at }) }
  const table = (name) => {
    const q = { f: [], n: 1e9, op: 'get' }, hit = () => rows.filter((r) => r.table === name && q.f.every((x) => x(r)))
    const run = () => {
      if (q.op === 'insert' || q.op === 'upsert') { for (const r of [].concat(q.v)) { const was = rows.find((x) => x.table === name && (r.tag ? x.tag === r.tag : x.collection === r.collection && x.id === r.id)); if (was) { if (q.op === 'insert') return { data: null, error: { message: 'duplicate key' } }; if (!q.o?.ignoreDuplicates) Object.assign(was, JSON.parse(JSON.stringify(r)), { updated_at: new Date().toISOString() }) } else rows.push({ table: name, sent_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...JSON.parse(JSON.stringify(r)) }) } return { data: [].concat(q.v), error: null } }
      if (q.op === 'delete') { hit().forEach((r) => rows.splice(rows.indexOf(r), 1)); return { data: null, error: null } }
      if (q.op === 'update') { const l = hit(); l.forEach((r) => Object.assign(r, JSON.parse(JSON.stringify(q.v)), { updated_at: new Date().toISOString() })); return { data: l.map((r) => ({ id: r.id })), error: null } }
      return { data: JSON.parse(JSON.stringify(hit().slice(0, q.n))), error: null }
    }
    const like = (v) => new RegExp('^' + v.replace(/[.+()]/g, '\\$&').replace(/%/g, '.*') + '$')
    const o = { select: () => o, eq: (p, v) => { q.f.push((r) => dig(r, p) === v); return o }, like: (p, v) => { const re = like(v); q.f.push((r) => re.test(String(dig(r, p) ?? ''))); return o }, in: (p, v) => { q.f.push((r) => v.includes(dig(r, p))); return o }, gte: (p, v) => { q.f.push((r) => String(dig(r, p)) >= v); return o }, not: (p, _x, v) => { q.f.push((r) => (dig(r, p) ?? null) !== v); return o }, order: () => o, limit: (n) => { q.n = n; return o },
      insert: (v) => { q.op = 'insert'; q.v = v; return o }, upsert: (v, x) => { q.op = 'upsert'; q.v = v; q.o = x; return o }, update: (v) => { q.op = 'update'; q.v = v; return o }, delete: () => { q.op = 'delete'; return o }, maybeSingle: async () => { const r = run(); return { data: r.data?.[0] || null, error: r.error } }, single: async () => { const r = run(); return { data: r.data?.[0] || null, error: r.error } }, then: (a, b) => Promise.resolve(run()).then(a, b) }
    return o
  }
  globalThis.__db = { from: table, storage: { from: () => ({ createSignedUrls: async (l) => ({ data: l.map((p) => ({ path: p, signedUrl: `https://files.example/object/sign/${p}?token=1` })) }) }) } }
  process.env.LIST_LINK_SECRET = 'made-up'; process.env.TELNYX_API_KEY = 'k'
  const out = []; let no = false
  globalThis.fetch = async (url, o = {}) => { const body = o.body ? JSON.parse(o.body) : undefined; let j = { data: [] }, status = 200; if (/phone_numbers/.test(url)) j = { data: [{ phone_number: '+17325550100', coexistence_state: 'active', messaging_profile_id: 'p1' }] }; if (/messages\/whatsapp$/.test(url)) { if (no) { status = 400; j = { errors: [{ code: '132001', detail: 'template name does not exist' }] } } else { out.push(body); j = { data: { id: 'sid-chat-' + out.length } } } } return { ok: status < 300, status, json: async () => j, headers: new Headers() } }
  const C = await load('lib/chat.server.ts'), G = await load('lib/chatpage.ts')
  const ago = (m) => new Date(Date.now() - m * 60000).toISOString(), him = (id, min, wa = {}) => put('notices', id, { id, wa: { from: '+17325550177', body: 'Hi', at: ago(min), ...wa } })
  him('wa.in1', 50); put('jobs', 'j1', { id: 'j1', name: '4 Sample Rd', address: '4 Sample Rd, Lakewood' }); put('team', 'yakov', { key: 'yakov', first: 'Yakov' })
  const D = (id, o = {}) => ({ jobId: 'j1', id, job: '4 Sample Rd', by: 'yakov', from: 'Yakov', words: 'It’s the west wall', to: [{ p: '7325550177', name: 'Sam Ortiz' }], ...o })
  const line = (id) => rows.find((r) => r.collection === 'notices' && r.id === `wa.c.${id}.7325550177`)?.data
  /* (Dec 30, 20:51) WhatsApp goes by hand, the way it is: whoever asks, nothing goes to Telnyx or Meta, and it isn't even asked */
  {
    const W = await load('lib/telnyx.server.ts', 'hand'), C0 = await load('lib/chat.server.ts', 'hand'), HAND = 'WhatsApp goes from your own phone', asked = []; const chatFetch = globalThis.fetch; globalThis.fetch = async (u) => { asked.push(String(u)); throw new Error('never') }
    is('by hand: nothing the server has sends anything', [await W.sendWhatsApp('7325550177', 'Hi'), await W.askWhatsApp('7325550177', 'Which?', [{ id: 'a', title: 'A' }]), await W.sendForm('7325550177', 'po', ['Sam', 'x']), await W.submitForms(), await W.formsNow()], Array(5).fill({ ok: false, why: HAND }))
    const g0 = await C0.chatOut(D('msg0')), Q = await load('lib/whatsapp.server.ts', 'hand'); is('by hand: a job’s message, from an app still open from before: his own phone', [g0.got['7325550177'], line('msg0')], [{ ok: false, own: true, why: HAND }, undefined])
    is('by hand: a PO David approved: someone in the office sends it', await Q.officeWrites({ phone: '7325550142', first: 'Philip', project: 'x', text: 'x', form: 'po', page: 'x' }), { ok: false, hand: true, why: HAND })
    put('waQueue', '7325550177', { id: '7325550177', items: [{ id: 'wa.q.1', text: 'old' }] }); is('by hand: what waited for his answer from before stays where it is', [await Q.sendQueued('7325550177'), rows.filter((r) => r.collection === 'waQueue').length], [0, 1]); rows.splice(rows.findIndex((r) => r.collection === 'waQueue'), 1)
    is('by hand: Telnyx and Meta were never asked for anything', asked, []); globalThis.fetch = chatFetch
    /* another number, connected on purpose */
    put('rules', 'k:waSoft', true); is('switched on by the admin: it sends again', await W.goesByHand(true), false)
    /* (Dec 31, 8:08, Jacob: "Everything was working fine till you told me to send for approval") answering: yes. What Meta has to approve: never asked, never used */
    { const FIRST = 'The first message goes from your own WhatsApp', w = []; globalThis.fetch = async (u, o = {}) => { w.push(`${o.method || 'GET'} ${String(u).replace(/^.*\/v2/, '')}`); throw new Error('never') }
      is('nothing goes to Meta for approval, whoever asks', [await W.submitForms(), await W.formsNow(), await W.sendForm('7325550177', 'po', ['Sam', 'x'], undefined, undefined, 'x')], [...Array(3).fill({ ok: false, why: FIRST })]); is('…and Telnyx isn’t even asked', w, [])
      is('a PO to someone who didn’t write today: someone in the office sends it', await (await load('lib/whatsapp.server.ts', 'first')).officeWrites({ phone: '7325550142', first: 'Philip', project: 'x', text: 'x', form: 'po', page: 'x' }), { ok: false, hand: true, why: FIRST }); globalThis.fetch = chatFetch }
    put('rules', 'k:waForms', true); await W.goesByHand(true)
  }
  const g1 = await C.chatOut(D('msg1')); is('chat: sent with the job and his name', [g1.got['7325550177'], out[0].whatsapp_message.text.body, out[0].to], [{ ok: true }, '*4 Sample Rd · Yakov*\nIt’s the west wall', '+17325550177'])
  is('chat: its line: the words alone, the job, whose, which message', [line('msg1').wa.body, line('msg1').jobId, line('msg1').wa.by, line('msg1').wa.msg, line('msg1').wa.sid], ['It’s the west wall', 'j1', 'yakov', 'msg1', 'sid-chat-1'])
  await C.chatOut(D('msg1')); is('chat: asked again (no signal the first time): never twice', out.length, 1)
  await C.chatOut(D('msg2', { words: 'By the window' })); is('chat: right after, the same job and person: not said again', out[1].whatsapp_message.text.body, 'By the window')
  const g3 = await C.chatOut(D('msg3', { by: 'ys', from: 'Yanky', words: 'Look at this', see: 'See the video' })), a3 = out[2].whatsapp_message.interactive
  is('chat: a video: a button that opens it', [a3?.type, a3?.body.text, a3?.action.parameters.display_text, a3?.action.parameters.url === g3.link, /\/v\/m\.j1\.msg3\./.test(g3.link)], ['cta_url', '*4 Sample Rd · Yanky*\nLook at this', 'See the video', true, true])
  const token = g3.link.split('/v/')[1]; is('chat: a link that was changed opens nothing', [C.chatOfToken(token), C.chatOfToken(token.replace('msg3', 'msg1')), C.chatOfToken(token + 'x')], [{ jobId: 'j1', id: 'msg3' }, null, null])
  rows.filter((r) => /^wa\.in/.test(r.id || '')).forEach((r) => { r.data.wa.at = ago(26 * 60) }); const n4 = out.length
  const g4 = await C.chatOut(D('msg4')); is('chat: he wrote more than a day ago: from our own phone, and nothing went', [g4.got['7325550177'].ok, g4.got['7325550177'].own, out.length], [false, true, n4])
  const g5 = await C.chatOut(D('msg5', { see: 'See the video' })); is('chat: with a video: the approved message, its page on the button', [g5.got['7325550177'], JSON.stringify(out[n4]?.whatsapp_message || {}).includes(g5.link.split('/v/')[1])], [{ ok: true }, true])
  no = true; const g6 = await C.chatOut(D('msg6', { see: 'See the video' })); is('chat: not approved: our own phone', [g6.got['7325550177'].ok, g6.got['7325550177'].own], [false, true]); no = false
  him('wa.in2', 2); is('chat: and the same one goes once he writes', [(await C.chatOut(D('msg4'))).got['7325550177'].ok, out.length], [true, n4 + 2])
  /* its page */
  put('chat', 'msg3', { id: 'msg3', jobId: 'j1', who: 'yakov', at: '2026-12-29T19:14:00Z', text: 'The west <wall>', media: [{ id: 'f1', kind: 'video' }, { id: 'f2', kind: 'photo' }] }); put('files', 'f1', { id: 'f1', path: 'p/1.mov', name: '1.mov', type: 'video/quicktime' }); put('notices', 'wa.in3', { id: 'wa.in3', wa: { from: '+17325550177', us: '+17325550100', at: ago(1) } })
  const res = await C.chatPage({ jobId: 'j1', id: 'msg3' }), html = await res.text(); is('chat: the page: the job, whose, when, the words safe, the video to keep, the photo still coming, where to answer', [res.status, /4 Sample Rd/.test(html), /From Yakov, Tuesday, December 29, 2:14 PM/.test(html), /The west &lt;wall&gt;/.test(html), /p\/1\.mov\?token=1&amp;download=1\.mov/.test(html), /still on its way up/.test(html), /wa\.me\/17325550100/.test(html)], [200, true, true, true, true, true, true])
  is('chat: another job’s: nothing', (await C.chatPage({ jobId: 'j2', id: 'msg3' })).status, 404); put('chat', 'msg3', { ...rows.find((r) => r.id === 'msg3').data, deleted: true }); is('chat: taken back', (await C.chatPage({ jobId: 'j1', id: 'msg3' })).status, 410)
  is('the first line: not again within two hours, again for another job or person', [G.headLine({ job: 'A', from: 'Yanky', by: 'ys', jobId: 'a' }, { by: 'ys', jobId: 'a', at: ago(30) }), G.headLine({ job: 'A', from: 'Yanky', by: 'ys', jobId: 'a' }, { by: 'yakov', jobId: 'a', at: ago(30) }), G.headLine({ job: 'B*', from: 'Yanky', by: 'ys', jobId: 'b' }, { by: 'ys', jobId: 'a', at: ago(1) }), G.headLine({ job: 'A', from: 'Yanky', by: 'ys', jobId: 'a' }, { by: 'ys', jobId: 'a', at: ago(130) })], ['', '*A · Yanky*\n', '*B · Yanky*\n', '*A · Yanky*\n'])
  globalThis.fetch = keepFetch; delete process.env.TELNYX_API_KEY
  /* which job a WhatsApp goes in */
  const J = await load('lib/wajob.ts'), data = { jobs: { a: { id: 'a', name: '4 Sample', stage: 'installation', contacts: [{ name: 'Sam', phone: '7325550177' }] }, b: { id: 'b', name: '9 Quarry Rd', stage: 'installation', contacts: [{ name: 'Sam', phone: '7325550177' }] } }, clients: {}, team: [] }
  const msg = (id, min, body, o = {}) => ({ id, ...(o.jobId ? { jobId: o.jobId } : {}), wa: { from: '+17325550177', at: ago(min), body, type: 'text', ...(o.wa || {}) } }), g = (m, l) => J.guessTalk(data, m, l).job
  const talk = [msg('1', 90, 'At 4 Sample the wall is wrong', { jobId: 'a' })]
  is('it says which job', g(msg('2', 1, 'and at 9 Quarry Rd we’re done'), talk), 'b'); is('what we were talking about, up to three hours', [g(msg('2', 1, 'Can you come tomorrow?'), talk), g(msg('2', 1, 'Can you come tomorrow?'), [msg('1', 300, 'x', { jobId: 'a' })])], ['a', undefined]); is('“ok thanks”: up to three days', [g(msg('2', 1, 'Ok thanks! 👍'), [msg('1', 1500, 'x', { jobId: 'a' })]), J.SMALL.test('Ok, tomorrow at 9'), J.SMALL.test('no no no'), J.SMALL.test('😀'.repeat(200) + ' x')], ['a', false, true, false]); is('a photo is never put by a guess', g(msg('2', 1, '', { wa: { type: 'image', media: [{ type: 'image/jpeg' }] } }), talk) || '', '')
  /* the server puts it there, and asks only when that was turned on */
  const P = await load('lib/waplace.server.ts'), place = async (list, asks) => { const all = new Map(list.map((r) => [r.id, { ...r, updated_at: r.data.wa.at }])), asked = []; const io = { notice: async (id) => all.get(id) || null, recent: async () => [...all.values()], save: async (r, d) => { all.set(r.id, { ...r, data: d }); return true }, records: async () => [...Object.values(data.jobs).map((j) => ({ collection: 'jobs', id: j.id, data: j }))], asks: async () => asks, ask: async (p, t, c) => { asked.push([p, t, c.map((x) => x.title)]); return true }, once: async () => true }; await P.waPlaceNow(io); return [list.map((r) => all.get(r.id).data.jobId || ''), asked] }
  const N = (id, min, body, jobId) => ({ id, data: { id, ...(jobId ? { jobId } : {}), wa: { from: '+17325550177', at: ago(min), body, type: 'text' } } })
  is('put in its job’s chat', await place([N('w1', 40, 'x', 'a'), N('w2', 5, 'When are you coming?')], false), [['a', 'a'], []]); is('nobody can tell: it isn’t asked by itself', await place([N('w3', 5, 'When are you coming?')], false), [[''], []]); is('…turned on: asked once, with his jobs', await place([N('w4', 5, 'When are you coming?')], true), [[''], [['7325550177', 'Which job is this about?', ['4 Sample', '9 Quarry Rd']]]]); is('…not for an ok', await place([N('w5', 5, 'Ok')], true), [[''], []])
  /* whose phone buzzes for what we write each other */
  const Du = await load('lib/chatdue.ts'), t0 = Date.now(), r = (id, sec, who, o = {}) => ({ id, data: { jobId: 'a', who, text: 'Wrong wall', at: new Date(t0 - sec * 1000).toISOString(), ...o } })
  const F = (fresh, o = {}) => ({ now: t0, fresh, wrote: new Map([['a', new Set(['yakov', 'office'])]]), opened: new Map(), job: (id) => (id === 'a' ? { name: '4 Sample', pm: 'ys', site: 'yakov' } : undefined), nameOf: (k) => ({ ys: 'Yanky', yakov: 'Yakov', office: 'Hudy' })[k] || '', ...o }), due = (w, f) => Du.chatDue(w, f).map((m) => [m.title, m.body, m.open.t])
  is('from Yakov: Yanky’s phone, and whoever wrote in it. Not his own, not someone else’s', [due('ys', F([r('1', 60, 'yakov')])), due('office', F([r('1', 60, 'yakov')])).length, due('yakov', F([r('1', 60, 'yakov')])).length, due('accounting', F([r('1', 60, 'yakov')])).length], [[['4 Sample', 'Yakov: Wrong wall', 'chat']], 1, 0, 0])
  is('a few at once: the last one; a video says so', due('ys', F([r('1', 90, 'yakov'), r('2', 30, 'yakov', { text: '', media: [{ kind: 'video' }] })])), [['4 Sample', 'Yakov: A video', 'chat']]); is('opened already, sent to the contractor, taken back, from an hour ago: nothing', [F([r('1', 60, 'yakov')], { opened: new Map([['a|ys', t0 - 5000]]) }), F([r('1', 60, 'yakov', { to: [{ p: '1' }] })]), F([r('1', 60, 'yakov', { deleted: true })]), F([r('1', 3700, 'yakov')])].map((f) => due('ys', f).length), [0, 0, 0, 0])
  /* how the number stands */
  const T = await load('lib/telnyx.server.ts'); is('how WhatsApp says the number is', [['CONNECTED', 'active'], ['', null], ['BANNED', 'active'], ['CONNECTED', 'active', '', 'review'], ['RESTRICTED'], ['PENDING', 'onboarding'], ['DISCONNECTED']].map((x) => T.standOf(...x).word), ['Connected', 'Connected', 'Blocked by WhatsApp', 'In review at WhatsApp', 'Limited by WhatsApp', 'WhatsApp is still connecting it', 'Disconnected'])
  /* what a download is called */
  const Sv = await load('tileos/lib/savefile.ts'); is('a download’s name', [Sv.saveName(['4 Sample', 'Powder room', 'Dec 29'], { video: true, type: 'video/quicktime' }), Sv.saveName(['A/B: "x"', undefined, 'Dec 29'], { video: false, was: 'IMG_1.HEIC' }), Sv.saveName([], { video: true })], ['4 Sample, Powder room, Dec 29.mov', 'A B x, Dec 29.heic', 'Video.mp4']); is('two of the same', Sv.eachOwn(['a.jpg', 'a.jpg', 'b.jpg']), ['a.jpg', 'a (2).jpg', 'b.jpg']); is('storage is asked to keep it, not open it', [Sv.keepLink('https://x/object/sign/b/1.mov?token=1', 'A, B.mov'), Sv.keepLink('blob:1', 'x')], ['https://x/object/sign/b/1.mov?token=1&download=A%2C%20B.mov', 'blob:1'])
}
/* ---- (Dec 30, 18:47) a discount tried on an estimate, only to look: what it comes to, and how far down it can go */
{ const C = await load('tileos/features/trycut.ts')
  const R = [{ k: 'a', item: 'Floor Tile Install', itemId: 'f', n: 100, qty: '100 SF', amount: 0, sold: 1800 }, { k: 'b', item: 'Floor Tile Install', itemId: 'f', n: 50, qty: '50 SF', amount: 0, sold: 900 }, { k: 'c', item: 'Wall Tile Install', itemId: 'w', n: 200, qty: '200 SF', amount: 0, sold: 4400 }, { k: 'd', item: 'Niche Install', itemId: 'n', n: 1, qty: '1', amount: 0, sold: 0 }]
  const all = 8000, cut = (what, how, v) => { const d = C.cutOf(R, all, { what, how, v }); return d && [d.sold, d.off] }
  is('all of it: a percent, dollars, a new price', [cut('all', 'pct', 10), cut('all', 'off', 500), cut('all', 'set', 7000)], [[7200, 800], [7500, 500], [7000, 1000]])
  is('nothing typed, or more off than there is: nothing', [cut('all', 'pct', 0), cut('all', 'off', 9000), C.cutOf([], 0, { what: 'all', how: 'pct', v: 10 })], [null, null, null])
  const f = C.cutOf(R, all, { what: 'floors', how: 'set', v: 16 }); is('the floors at $16: only their lines, and the price of one before and after', [f.sold, f.off, [...f.lines], f.each, f.unit], [7700, 300, [['a', 1600], ['b', 800]], [18, 16], 'SF'])
  is('dollars off one kind of work: shared by its lines', [...C.cutOf(R, all, { what: 'item:f', how: 'off', v: 270 }).lines], [['a', 1620], ['b', 810]])
  is('a kind with nothing priced on it', C.cutOf(R, all, { what: 'item:n', how: 'pct', v: 10 }), null)
  is('the lowest it can go to at half', [C.leastFor(18250, 50), C.leastFor(100, 45), C.leastFor(0, 50)], [36500, 223, 0])
  is('how much off that is, never said as more than it is', [C.pctOff(52020, 36500), C.pctOff(1000, 975), C.pctOff(1000, 999)], [29, 2.5, 0.1]) }
{ const W = await load('tileos/features/estlist.ts'), items = [{ id: 'f', name: 'Floor Tile Install', qb: 'Floor Tile Install', unit: 'SF', type: 'labor' }, { id: 'w', name: 'Wall Tile Install', qb: 'Wall Tile Install', unit: 'SF', type: 'labor' }]
  const L = [{ k: 'h', kind: 'head', text: 'KITCHEN', amount: 0 }, { k: '1', kind: 'work', text: 'Floor', item: 'Floor Tile Install', qty: 100, rate: 18, amount: 1800 }, { k: '2', kind: 'work', text: 'Floor by the sink (26sf)', item: 'Floor Tile Install', qty: 1, rate: 468, amount: 468 }, { k: '3', kind: 'work', text: 'Wall', item: 'Wall Tile Install', qty: 10, rate: 22, amount: 220 }]
  const at = (c) => W.withCut({ items }, L, c)
  is('put on the estimate: the new price on each floor line, also one written as “1” with its size in the words', at({ what: 'floors', how: 'set', v: 16 }).map((l) => [l.rate ?? null, l.amount]), [[null, 0], [16, 1600], [416, 416], [22, 220]])
  is('…on all of it: one more line', (({ kind, text, qty, rate, amount }) => ({ kind, text, qty, rate, amount }))(at({ what: 'all', how: 'pct', v: 10 }).at(-1)), { kind: 'work', text: 'Discount 10%', qty: 1, rate: -248.8, amount: -248.8 })
  is('…to a new price', at({ what: 'all', how: 'set', v: 2400 }).reduce((n, l) => n + l.amount, 0), 2400) }
console.log(`${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0)
