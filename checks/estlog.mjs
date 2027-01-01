/* (Dec 25, 16:56, Jacob: "if anything gets touched or updated, everybody knows and sees it") what changed in an estimate, line by line (src/lib/estdiff.ts). No screen */
import { load } from './loadts.mjs'
const { estMoves } = await load('lib/estdiff.ts')
let ok = 0, bad = 0
const is = (w, g, x = true) => { const good = typeof x === 'function' ? x(g) : JSON.stringify(g) === JSON.stringify(x); if (good) ok++; else { bad++; console.log('✗', w, '\n   got ', JSON.stringify(g), '\n   want', typeof x === 'function' ? '(a rule)' : JSON.stringify(x)) } }
const R = (desc) => ({ item: '-', desc, qty: 1, amount: 0 }), L = (item, qty, rate, x = {}) => ({ item, desc: item, qty, rate, amount: Math.round(qty * rate * 100) / 100, ...x }), E = (...lines) => ({ lines }), U = (i) => (/Floor|Wall/.test(i || '') ? 'SF' : /Edge/.test(i || '') ? 'LF' : 'EA')
const was = E(R("MASTER BATHROOM (10.5x12) Shower to ceiling"), L('Floor Tile Install', 120, 18), L('Wall Tile Install', 312, 22), L('Niche Install', 2, 250), R('POWDER ROOM'), L('Floor Tile Install', 27, 18), L('Saddle Install', 1, 75))
const s = (m) => [m.kind, m.room || '', m.what, m.from || '', m.to || '', m.was, m.now]
is('nothing changed: nothing', estMoves(was, JSON.parse(JSON.stringify(was)), U), [])
{ const now = JSON.parse(JSON.stringify(was)); now.lines[1] = L('Floor Tile Install', 126, 18); is('more of one: that room’s, and not the other room’s', estMoves(was, now, U).map(s), [['changed', 'Master bathroom', 'Floor Tile Install', '120 SF × $18', '126 SF × $18', 2160, 2268]]) }
{ const now = JSON.parse(JSON.stringify(was)); now.lines[2] = L('Wall Tile Install', 312, 20.5); is('another price', estMoves(was, now, U).map(s), [['changed', 'Master bathroom', 'Wall Tile Install', '312 SF × $22', '312 SF × $20.50', 6864, 6396]]) }
{ const now = JSON.parse(JSON.stringify(was)); now.lines.splice(3, 1); now.lines.push(L('Floor Border', 40, 4)); is('one taken off, one new', estMoves(was, now, U).map(s), [['new', 'Powder room', 'Floor Border', '', '40 SF × $4', 0, 160], ['gone', 'Master bathroom', 'Niche Install', '2 × $250', '', 500, 0]]) }
{ const now = E(was.lines[0], was.lines[3], was.lines[1], was.lines[2], ...was.lines.slice(4)); is('moved around in its room: nothing changed', estMoves(was, now, U), []) }
{ const a = E(R('HALL'), L('Floor Tile Install', 10, 18), L('Floor Tile Install', 20, 18)), b = E(R('HALL'), L('Floor Tile Install', 10, 18), L('Floor Tile Install', 25, 18)); is('two of the same in a room: the second one', estMoves(a, b, U).map(s), [['changed', 'Hall', 'Floor Tile Install', '20 SF × $18', '25 SF × $18', 360, 450]]) }
{ const a = E({ desc: 'DEMO AND CARTING\nall of it', qty: 1, rate: 850, amount: 850 }), b = E({ desc: 'DEMO AND CARTING\nall of it', qty: 1, rate: 950, amount: 950 }); is('no product: its own words; one of it: only its price', estMoves(a, b).map(s), [['changed', '', 'Demo and carting', '$850', '$950', 850, 950]]) }
{ const a = E(L('Discount', 1, -200)), b = E(L('Discount', 1, -500)); is('a discount', estMoves(a, b).map((m) => [m.was, m.now]), [[-200, -500]]) }
is('a room’s heading reworded: nothing to say', estMoves(was, E(R('MASTER BATHROOM (10.5x12) Shower to ceiling '), ...was.lines.slice(1)), U), [])
console.log(`${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0)
