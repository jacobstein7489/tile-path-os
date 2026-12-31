/* (Dec 31, 16:57) "at the bottom, we put waterproofing, and in here, it went into top bathroom 3 because that's the last thing": a blank line in QuickBooks ends the room. No screen */
import { load } from './loadts.mjs'
const E = await load('lib/estlines.ts'), H = await load('lib/estheads.ts'), P = await load('tileos/features/poest.ts'), L = await load('tileos/features/qbestlist.tsx'), W = await load('tileos/features/estlist.ts'), S = await load('tileos/features/qbscope.ts'), O = await load('lib/popage.ts')
let ok = 0, bad = 0
const is = (n, got, want) => { const y = typeof want === 'function' ? want(got) : JSON.stringify(got) === JSON.stringify(want); y ? ok++ : (bad++, console.log('✗', n, '\n   got ', JSON.stringify(got), '\n   want', typeof want === 'function' ? want.toString() : JSON.stringify(want))) }
/* a made-up estimate, laid out like theirs: a blank line before each heading, and before what's for all of it */
let id = 0
const text = (t) => ({ Id: String(++id), LineNum: id, DetailType: 'DescriptionOnly', ...(t ? { Description: t } : {}), DescriptionLineDetail: {} })
const item = (name, desc, qty, rate) => ({ Id: String(++id), LineNum: id, DetailType: 'SalesItemLineDetail', Description: desc, Amount: Math.round(qty * rate * 100) / 100, SalesItemLineDetail: { ItemRef: { value: 'i' + name.length, name }, Qty: qty, UnitPrice: rate } })
const raw = { Line: [text('2ND FLOOR'), text(''), text('HALL BATHROOM #2 (5x8) 8\' ceiling'), item('Floor Tile Install', 'Install Floor Tile 12x24', 40, 6.95), item('Wall Tile Install', 'Install Wall Tile', 90, 5.95), text(''),
  text('TUB BATHROOM #3 (5x7) half tiled'), item('Floor Tile Install', 'Install Floor Tile 24x24', 27, 6.95), item('Saddle', 'Install saddle 36"', 1, 0), text(''), item('Waterproofing', 'Membrane on wet walls', 6, 250), text(''), text('ALL FLOORS'), item('Cover Floors', 'Optional. Cover with paper', 1172, 0), text(''), item('Setting Material', 'FOR OFFICE USE ONLY', 1, 0),
  { Amount: 2400, DetailType: 'SubTotalLineDetail', SubTotalLineDetail: {} }] }
const lines = E.estLines(raw.Line)
is('the work under a blank line, with no heading, says so; nothing else does', lines.filter((l) => l.apart).map((l) => l.item), ['Waterproofing', 'Setting Material'])
is('a blank line isn’t a line', lines.length, 11)
const rooms = L.qbRooms({ lines })
is('each in its room, and what’s for all of it by itself', rooms.map((r) => [r.name.split(' (')[0], r.floor || '', r.lines.map((l) => l.item || '')]), [['', '2nd floor', []], ['HALL BATHROOM #2', '2nd floor', ['Floor Tile Install', 'Wall Tile Install']], ['TUB BATHROOM #3', '2nd floor', ['Floor Tile Install', 'Saddle']], ['Whole job', '', ['Waterproofing']], ['ALL FLOORS', '2nd floor', ['Cover Floors']], ['Whole job', '', ['Setting Material']]].filter((r) => r[0]))
is('one with no blank lines reads as before', L.qbRooms({ lines: E.estLines(raw.Line.filter((l) => l.Description || l.Amount != null)) }).map((r) => r.lines.length), [2, 3, 2])
is('a heading, a blank, and its work: still its work', L.qbRooms({ lines: E.estLines([text('KITCHEN'), text(''), item('Floor Tile Install', 'x', 10, 5)]) }).map((r) => [r.name, r.lines.length]), [['KITCHEN', 1]])
is('“for all as described above” is for what’s over it, blank or not', E.estLines([text('KITCHEN'), item('Floor Tile Install', 'Floor', 10, 0), text(''), item('Labor', 'Complete installation as described above', 1, 5000)]).some((l) => l.apart), false)
is('what it’s for, in a few words: its rooms', L.qbWhat({ lines }), (t) => !/whole job/i.test(t))
/* the window it opens in: a sheet of its own, no name we made up */
is('the estimate’s own page: by itself', L.qbWork({ lines }).filter((r) => r.whole).map((r) => [r.name, r.lines.map((l) => l.text)]), [['', ['Membrane on wet walls']], ['', ['FOR OFFICE USE ONLY']]])
is('the one who reads the scope is told', S.estimateText({ lines, customer: 'x', date: '2026-12-31', total: 1 }).split('\n').filter((l) => /^==/.test(l)), ['== 2ND FLOOR ==', '== HALL BATHROOM #2 (5x8) 8\' ceiling ==', '== TUB BATHROOM #3 (5x7) half tiled ==', '== Whole job ==', '== ALL FLOORS ==', '== Whole job =='])
/* his PO */
const items = [['f', 'Floor Tile Install', 'SF'], ['w', 'Wall Tile Install', 'SF'], ['wp', 'Waterproofing', 'EA'], ['c', 'Cover Floors', 'SF'], ['s', 'Saddle', 'EA']].map(([id, name, unit]) => ({ id, name, unit, type: 'labor', cost: 0, qb: name })).concat({ id: 'm', name: 'Setting Material', unit: 'EA', type: 'material', cost: 0, qb: 'Setting Material' })
const st = { jobs: { j: { id: 'j', name: 'x' } }, items, rules: {} }, po = P.poFromEstimates(st, 'j', (i) => ({ f: 3.75, w: 3.25, wp: 60, c: 0.2 })[i] || 0, [{ id: 'e', doc: '1', date: '2026-12-01', customer: 'x', customerId: '1', total: 1, status: 'Accepted', lines }], ['e'])
is('on the PO: the waterproofing isn’t the last bathroom’s', po.lines.map((l) => [l.item, l.room.split(' (')[0]]), [['Floor Tile Install', 'HALL BATHROOM #2'], ['Wall Tile Install', 'HALL BATHROOM #2'], ['Floor Tile Install', 'TUB BATHROOM #3'], ['Waterproofing', 'Whole job'], ['Cover Floors', 'ALL FLOORS']])
is('6 × 60', po.lines[3].amount, 360)
const old = po.lines.map((l) => (l.item === 'Waterproofing' ? { ...l, n: 5, room: po.lines[2].room, floor: '2ND FLOOR' } : l)), fixed = P.outOfRooms(old, po.lines)
is('one from before: out of the last room, how much and his price as they were', [fixed[3].room, fixed[3].floor ?? null, fixed[3].n, fixed[3].rate, fixed.filter((l, i) => l !== old[i]).length], ['Whole job', null, 5, 60, 1])
is('right already: the same one back', P.outOfRooms(po.lines, po.lines) === po.lines, true)
is('the same work in that room on the estimate too: it stays', P.outOfRooms(old, [...po.lines, { ...old[3] }]) === old, true)
is('under its floors: on none of them, and it says whole job once', H.byFloor([{ room: 'Bath', floor: '2nd floor' }, { room: 'Hall', floor: '2nd floor' }, { room: 'Whole job' }]).map((g) => [g.floor, g.areas.map((a) => H.underFloor(a.room, g.floor))]), [['2nd floor', ['Bath', 'Hall']], ['Whole job', ['']]])
/* changed here: the blank lines he has there stay */
const w = E.linesOf(raw)
is('opened to change: a heading with no words over it', w.filter((l) => l.gap).map((l) => [l.kind, l.text, raw.Line.find((x) => x.Id === l.id).DetailType]), [['head', '', 'DescriptionOnly'], ['head', '', 'DescriptionOnly']])
const parts = W.sectionsOf(w.map((l, i) => ({ ...l, k: 'k' + i }))), blocks = W.blocksOf(parts); is('its own block, on no floor', blocks.map((b) => [b.floor != null, b.rooms.length, !!b.whole]), [[true, 2, false], [false, 2, true], [false, 1, true]])
const back = async (ls) => (await E.toQuickBooks(ls, raw, async () => 'i1')).map((x) => (x.DetailType === 'DescriptionOnly' ? x.Description || '' : x.SalesItemLineDetail.ItemRef.name || x.SalesItemLineDetail.ItemRef.value))
const same = raw.Line.filter((x) => x.Id).map((x) => (x.DetailType === 'DescriptionOnly' ? x.Description || '' : x.SalesItemLineDetail.ItemRef.name))
is('sent back as it is: every blank line where it was', await back(w), same)
is('its ids are the ones it had', (await E.toQuickBooks(w, raw, async () => 'i1')).map((x) => x.Id), raw.Line.filter((x) => x.Id).map((x) => x.Id))
is('a room deleted: its blank line goes with it, the rest stay', await back(w.filter((l) => !/HALL BATHROOM/.test(l.text) && !['Install Floor Tile 12x24', 'Install Wall Tile'].includes(l.text))), ['2ND FLOOR', '', 'TUB BATHROOM #3 (5x7) half tiled', 'Floor Tile Install', 'Saddle', '', 'Waterproofing', '', 'ALL FLOORS', 'Cover Floors', '', 'Setting Material'])
is('a name typed over it: it’s a heading there', (await back(w.map((l) => (l.gap ? { ...l, text: 'WATERPROOFING' } : l)))).filter((x) => x === 'WATERPROOFING').length, 2)
is('a new line at the end of the whole job’s: with it', (await back([...w.slice(0, 8), ...w.slice(8, 10), { kind: 'work', text: 'Seal', amount: 100, rate: 100, qty: 1 }, ...w.slice(10)])).slice(8, 13), (l) => l.includes('Waterproofing'))
is('his own page: the heading is ours, in plain words', O.renderPO({ name: 'Philip', id: 'PO-1', rev: 1, job: 'x', lines: O.hisLines(po.lines), rooms: [], total: 1 }), (h) => /Whole job/.test(h))
console.log(`${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0)
