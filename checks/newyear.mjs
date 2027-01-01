/* (Jan 1, 2027) the server reads a to-do's day the way the app does: no year said, the one nearest the day it was saved. node checks/newyear.mjs */
import { load } from './loadts.mjs'
let ok = 0, bad = 0
const is = (w, g, x = true) => { if (JSON.stringify(g) === JSON.stringify(x)) ok++; else { bad++; console.log('✗', w, '\n   got ', JSON.stringify(g), '\n   want', JSON.stringify(x)) } }
globalThis.__db = {}
const { dueDay } = await load('lib/remind.server.ts')
is('kept in December, touched in January: the one just gone', dueDay('Dec 30', '2027-01-01'), '2026-12-30')
is('the same, in the middle of January', dueDay('Dec 7', '2027-01-15'), '2026-12-07')
is('said in December for January', dueDay('Jan 5', '2026-12-29'), '2027-01-05')
is('with its year', dueDay('Jan 5, 2027', '2026-12-29'), '2027-01-05')
is('any other time of the year: as always', [dueDay('Oct 21', '2026-10-14'), dueDay('Nov 3', '2026-10-14'), dueDay('Sep 30', '2026-10-14')], ['2026-10-21', '2026-11-03', '2026-09-30'])
is('words', [dueDay('Today', '2027-01-01'), dueDay('Tomorrow', '2026-12-31'), dueDay('Mon', '2027-01-01'), dueDay('3 days late', '2027-01-01')], ['2027-01-01', '2027-01-01', '2027-01-04', '2026-12-29'])
console.log(`${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0)
