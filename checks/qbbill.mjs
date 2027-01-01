/* (Dec 31, 22:24, Jacob: "I think we should automate it no?") an installer's approved bill into QuickBooks (src/lib/qbbill.ts), with a pretend QuickBooks that refuses what the real
   one refuses: a line that isn't how many × each, a product that isn't bought, a job that's gone, a PO line that isn't there, a closed month. No screen, no network */
import { load } from './loadts.mjs'
const { writeBill, dropBill, billsNow } = await load('lib/qbbill.ts'), { writePo } = await load('lib/qbpo.ts')
let ok = 0, bad = 0
const is = (n, got, want = true) => { const y = typeof want === 'function' ? want(got) : JSON.stringify(got) === JSON.stringify(want); y ? ok++ : (bad++, console.log('✗', n, '\n   got ', JSON.stringify(got), '\n   want', typeof want === 'function' ? want.toString() : JSON.stringify(want))) }
class Err extends Error { constructor(code, msg, why = 'api') { super(msg); this.code = code; this.why = why } }
const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10), copy = (x) => JSON.parse(JSON.stringify(x))
const det = (l) => l.ItemBasedExpenseLineDetail || l.AccountBasedExpenseLineDetail
function books(o = {}) {
  const q = { calls: [], answers: new Map(), next: 900, Vendor: [], Customer: [], Item: [], Account: [], PurchaseOrder: [], Bill: [], BillPayment: [], Estimate: [], ...o }
  const find = (what, id) => q[what].find((x) => String(x.Id) === String(id))
  const check = (b, what) => {
    for (const l of b.Line) {
      const d = det(l)
      if (d.CustomerRef && !find('Customer', d.CustomerRef.value)) throw new Err('2500', 'Invalid Reference Id · Names element id not found')
      if (d.ItemRef && !find('Item', d.ItemRef.value)?.ExpenseAccountRef) throw new Err('6000', 'A business validation error has occurred while processing your request · Business Validation Error: You must select an account for this transaction.')
      if (d.ItemRef && Math.abs(d.Qty * d.UnitPrice - l.Amount) > 0.0050001) throw new Err('6070', 'Amount is not equal to UnitPrice * Qty')
      for (const t of l.LinkedTxn || []) { const p = find('PurchaseOrder', t.TxnId); if (o.noties || !p?.Line.some((x) => String(x.Id) === t.TxnLineId)) throw new Err('2030', o.oddsay ? 'Something went wrong' : 'Invalid ID · LinkedTxn.TxnLineId') }
    }
    if (o.closedTo && what === 'Bill' && (b.TxnDate || day(0)) <= o.closedTo) throw new Err('6210', 'Account Period Closed, Cannot Update Through Services API')
  }
  const io = {
    fail: (why, d) => Object.assign(new Error(d), { why }), quote: (t) => `'${String(t).replace(/'/g, "\\'")}'`,
    query: async (sql) => {
      q.calls.push(sql); const [, what, rest = ''] = /^SELECT \* FROM (\w+)(?: WHERE (.*?))?(?: MAXRESULTS \d+)?$/.exec(sql) || []; if (!what) throw new Err('4000', 'Error parsing query')
      let list = q[what] || []; const eq = (k) => new RegExp(`${k} = '((?:[^'\\\\]|\\\\.)*)'`).exec(rest)?.[1]
      if (/Active = true/.test(rest)) list = list.filter((x) => x.Active !== false); if (eq('Name')) list = list.filter((x) => x.Name === eq('Name')); if (eq('AccountType')) list = list.filter((x) => x.AccountType === eq('AccountType'))
      const ids = /Id IN \(([^)]*)\)/.exec(rest)?.[1]; if (ids) list = list.filter((x) => ids.includes(`'${x.Id}'`))
      const since = /TxnDate >= '([\d-]+)'/.exec(rest)?.[1]; if (since) list = list.filter((x) => (x.TxnDate || day(0)) >= since); return list.length ? { [what]: copy(list) } : {}
    },
    api: async (m, path, body, opt = {}) => {
      const [, what, id] = path.split('/'), name = { vendor: 'Vendor', customer: 'Customer', purchaseorder: 'PurchaseOrder', bill: 'Bill', billpayment: 'BillPayment', estimate: 'Estimate' }[what]; q.calls.push(`${m} ${path}${opt.query?.requestid ? ' ' + opt.query.requestid : ''}${opt.query?.operation ? ' ' + opt.query.operation : ''}`)
      if (m === 'GET') { const x = find(name, id); if (!x) throw new Err('610', 'Object Not Found'); return { [name]: copy(x) } }
      if (opt.query?.operation === 'delete') { const x = find(name, body.Id); if (x.SyncToken !== body.SyncToken) throw new Err('5010', 'Stale Object Error'); q[name] = q[name].filter((y) => y !== x); return { [name]: { Id: body.Id, status: 'Deleted' } } }
      const word = opt.query?.requestid; if (word && q.answers.has(word)) { const a = q.answers.get(word); if (a.err) throw a.err; return a.ok }
      const give = (f) => { try { const r = f(); if (word) q.answers.set(word, { ok: r }); return r } catch (e) { if (word) q.answers.set(word, { err: e }); throw e } }
      return give(() => {
        if (name === 'Vendor') { const v = { ...body, Id: String(q.next++), Active: true }; q.Vendor.push(v); return { Vendor: v } }
        check(body, name); const keep = (b) => { b.Line = b.Line.map((l, i) => ({ ...l, Id: l.Id || String(i + 1 + (b.n = (b.n || 0) + 10)) })); b.TotalAmt = Math.round(b.Line.reduce((n, l) => n + l.Amount, 0) * 100) / 100; if (name === 'Bill') { b.Balance = b.TotalAmt; b.LinkedTxn = [...new Set(b.Line.flatMap((l) => (l.LinkedTxn || []).map((t) => t.TxnId)))].map((TxnId) => ({ TxnId, TxnType: 'PurchaseOrder' })); b.LinkedTxn.forEach((t) => { const p = find('PurchaseOrder', t.TxnId); p.LinkedTxn = [...(p.LinkedTxn || []), { TxnId: b.Id, TxnType: 'Bill' }] }) } return b }
        if (body.Id) { const was = find(name, body.Id); if (was.SyncToken !== body.SyncToken) throw new Err('5010', 'Stale Object Error'); Object.assign(was, copy(body), { SyncToken: String(Number(was.SyncToken) + 1) }); return { [name]: copy(keep(was)) } }
        if (body.DocNumber && q[name].some((x) => x.DocNumber === body.DocNumber)) throw new Err('6140', 'Duplicate Document Number Error · You must specify a different number.')
        const x = keep({ TxnDate: day(0), ...copy(body), Id: String(q.next++), SyncToken: '0' }); q[name].push(x); return { [name]: copy(x) }
      })
    },
  }
  return { q, io }
}
const item = (Id, Name, buy, x = {}) => ({ Id, Name, FullyQualifiedName: Name, Type: 'Service', Active: true, ...(buy ? { ExpenseAccountRef: { value: '71' } } : {}), ...x })
const V = [{ Id: '11', DisplayName: 'Sample Stone Yard' }, { Id: '12', DisplayName: 'Philip Sample' }]
const base = () => ({ Vendor: copy(V), Customer: [{ Id: '21', DisplayName: '48 Harbor Lane', Active: true }, { Id: '22', DisplayName: '12 Sample Road', Active: true }], Item: [item('1', 'Floor Tile Install', true), item('2', 'Design', false), item('4', 'Labor', true)], Account: [{ Id: '33', Name: 'Accounts Payable', AccountType: 'Accounts Payable' }, { Id: '71', Name: 'Subcontractors', AccountType: 'Cost of Goods Sold' }] })
const W = ['Master bath · Floor tile · 126 SF', 'Master bath · Wall tile · 186 SF', 'Master bath · Niche · 2']
const poIn = (x = {}) => ({ key: 'p1', vendorId: '12', vendorName: 'Philip Sample', customerId: '21', docNumber: 'PO-1055', note: 'From Tile OS · PO-1055 · 48 Harbor Lane', lines: [{ amount: 472.5, n: 126, rate: 3.75, itemName: 'Floor Tile Install', description: W[0] }, { amount: 697.5, n: 186, rate: 3.75, itemName: 'Labor', description: W[1] }, { amount: 100, n: 2, rate: 50, itemName: 'Design', description: W[2] }], ...x })
const line = (at, pay, x = {}) => ({ amount: pay, description: W[at].replace(/ · [^·]*$/, ''), customerId: '21', ...x })
const bill = (po, x = {}) => ({ key: 'b1', word: 'philip.2026-12-28', vendorId: '12', vendorName: 'Philip Sample', date: day(1), doc: 'Philip 12-28-26', note: 'Dec 28 to Jan 2', lines: [line(0, 472.5, { n: 126, rate: 3.75, po: { id: po, words: W[0], at: 0, pay: 472.5 } }), line(1, 375, { n: 100, rate: 3.75, po: { id: po, words: W[1], at: 1, pay: 697.5 } })], ...x })
const withPo = async (o = {}) => { const b = books({ ...base(), ...o }); const r = await writePo(poIn(), b.io); b.q.calls.length = 0; return { ...b, po: r.id } }
const say = (b) => b.Line.map((l) => [det(l).ItemRef?.value || `acct ${det(l).AccountRef.value}`, l.Amount, det(l).Qty ?? null, det(l).UnitPrice ?? null, det(l).CustomerRef?.value ?? null, l.LinkedTxn?.[0]?.TxnLineId ?? null])

{ const { q, io, po } = await withPo(), r = await writeBill(bill(po), io), p = q.PurchaseOrder[0]
  is('it goes in: on him, dated the day he sent it, its own number', [r.ok, r.vendorId, r.doc, q.Bill[0].TxnDate, q.Bill.length], [true, '12', 'Philip 12-28-26', day(1), 1])
  is('each line on the PO’s own line: its product, its job, how many × his price', say(q.Bill[0]), [['1', 472.5, 126, 3.75, '21', p.Line[0].Id], ['4', 375, 100, 3.75, '21', p.Line[1].Id]])
  is('it says it’s on his PO', r.onPo); is('its note finds it again', q.Bill[0].PrivateNote, 'From Tile OS · bill philip.2026-12-28 · Dec 28 to Jan 2'); is('one try', q.calls.filter((c) => /^POST/.test(c)), ['POST /bill b1'])
  const again = await writeBill(bill(po, { key: 'b9' }), io); is('asked again after a dropped connection: the same one', [again.ok, again.id === r.id, q.Bill.length], [true, true, 1])
  const more = await writeBill(bill(po, { qbId: r.id, lines: [bill(po).lines[0]] }), io); is('approved again for less: changed there, not made twice', [more.ok, more.id === r.id, q.Bill.length, q.Bill[0].TotalAmt], [true, true, 1, 472.5])
  /* the next week: the rest of the walls, the same PO */
  const next = await writeBill(bill(po, { key: 'b2', word: 'philip.2027-01-04', doc: 'Philip 01-04-27', date: day(0), lines: [line(1, 322.5, { n: 86, rate: 3.75, po: { id: po, words: W[1], at: 1, pay: 697.5 } })], taken: [r.id] }), io); is('the next week’s: another bill, on the same line of the PO', [next.ok, next.id !== r.id, q.Bill.length, say(q.Bill[1])[0][5]], [true, true, 2, p.Line[1].Id])
  /* the PO is changed after he billed on it: each line stays the one he billed */
  const ids = p.Line.map((l) => l.Id), rev = await writePo(poIn({ qbId: po, lines: [poIn().lines[1], { amount: 60, n: 20, rate: 3, itemName: 'Labor', description: 'Hall · Floor tile · 20 SF' }, { ...poIn().lines[0], amount: 480, n: 128, description: 'Master bath · Floor tile · 128 SF' }, poIn().lines[2]] }), io)
  is('his PO changed after: the lines he billed are still those lines there', [rev.ok, q.PurchaseOrder[0].Line.map((l) => [l.Description, ids.indexOf(l.Id)])], [true, (x) => 1].map((v) => (typeof v === 'function' ? q.PurchaseOrder[0].Line.map((l, i) => [l.Description, [1, 0, -1, 2][i]]) : v)).slice(0, 2).map((v, i) => (i ? q.PurchaseOrder[0].Line.map((l) => [l.Description, ids.indexOf(l.Id)]) : v)))
  is('the walls and the niche kept theirs', [q.PurchaseOrder[0].Line.find((l) => l.Description === W[1]).Id === ids[1], q.PurchaseOrder[0].Line.find((l) => l.Description === W[2]).Id === ids[2]], [true, true]) }
{ const { q, io, po } = await withPo({ noties: true }), r = await writeBill(bill(po), io); is('a QuickBooks that won’t tie it to the PO: in, without that, and it says so', [r.ok, !!r.onPo, say(q.Bill[0]).map((l) => l[5]), say(q.Bill[0]).map((l) => l[0])], [true, false, [null, null], ['1', '4']]); is('each try its own word', q.calls.filter((c) => /^POST \/bill/.test(c)), ['POST /bill b1', 'POST /bill b1.1']) }
{ const { q, io, po } = await withPo({ noties: true, oddsay: true }), r = await writeBill(bill(po), io); is('it says no and not why: once more without the PO', [r.ok, q.Bill.length], [true, 1]) }
{ const { q, io, po } = await withPo(), r = await writeBill(bill(po, { lines: [line(1, 348.75, { po: { id: po, words: W[1], at: 1, pay: 697.5 } }), { amount: 150, description: 'Moved the toilet · Not on his PO', customerId: '21' }] }), io); is('half of a line, and work that isn’t on the PO: on the job, on what his work is on', [r.ok, say(q.Bill[0])], [true, [['4', 348.75, 1, 348.75, '21', q.PurchaseOrder[0].Line[1].Id], ['4', 150, 1, 150, '21', null]]]) }
{ const { q, io } = await withPo(), r = await writeBill(bill('555', { lines: [line(0, 90, { itemName: 'Floor Tile Install', po: { id: '555', words: W[0], at: 0, pay: 90 } }), line(1, 10, { customerId: '99' })] }), io); is('its PO isn’t there any more, or the job: in all the same, and it says so', [r.ok, !!r.onPo, r.nojob, say(q.Bill[0]).map((l) => [l[0], l[4], l[5]])], [true, false, true, [['1', '21', null], ['4', null, null]]]) }
{ const { q, io, po } = await withPo(), two = bill(po, { lines: [line(0, 1, { po: { id: po, words: 'other words', at: 0, pay: 472.5 } }), line(1, 1, { po: { id: po, words: 'other words', at: 1, pay: 5 } })] }); await writeBill(two, io); is('a line with other words there: where it is, only when it pays the same', say(q.Bill[0]).map((l) => l[5] !== null), [true, false]) }
/* by hand there already */
{ const by = (x = {}) => withPo({ Bill: [{ Id: '700', SyncToken: '0', DocNumber: '88', TxnDate: day(2), VendorRef: { value: '12' }, TotalAmt: 847.5, Balance: 847.5, Line: [], ...x }] })
  const a = await by(), r = await writeBill(bill(a.po), a.io); is('put in there by hand: that one is its copy, not a second', [r.ok, r.id, r.linked, a.q.Bill.length], [true, '700', true, 1])
  const p = await by({ Balance: 0 }), rp = await writeBill(bill(p.po), p.io); is('and paid there already: it says so', [rp.linked, rp.paid], [true, true])
  for (const [n, x, t] of [['another sum', { TotalAmt: 847 }], ['somebody else’s', { VendorRef: { value: '11' } }], ['a month ago', { TxnDate: day(30) }], ['one of ours', { PrivateNote: 'From Tile OS · bill philip.2026-12-21' }], ['another week’s copy already', {}, ['700']]]) { const c = await by(x), rc = await writeBill(bill(c.po, t ? { taken: t } : {}), c.io); is(`not that one: ${n}`, [rc.ok, !!rc.linked, c.q.Bill.length], [true, false, 2]) } }
/* what QuickBooks says no to */
{ const { q, io, po } = await withPo({ closedTo: day(1) }), r = await writeBill(bill(po), io); is('the month is closed: dated today', [r.ok, q.Bill[0].TxnDate], [true, day(0)]) }
{ const { q, io, po } = await withPo({ Bill: [{ Id: '700', SyncToken: '0', DocNumber: 'Philip 12-28-26', TxnDate: day(3), VendorRef: { value: '11' }, TotalAmt: 1, Balance: 1, Line: [] }] }), r = await writeBill(bill(po), io); is('the number is used: another', [r.ok, r.doc !== 'Philip 12-28-26' && /^Philip 12-28-26-\w{4}$/.test(r.doc), r.onPo], [true, true, true]) }
{ const { io, po } = await withPo(), r = await writeBill(bill(po, { vendorId: undefined, vendorName: 'Nobody Here' }), io); is('nobody there is him for sure: asked', [r.ok, r.why, r.vendors.length], [false, 'novendor', 2]) }
/* taken back, paid */
{ const { q, io, po } = await withPo(), r = await writeBill(bill(po), io); is('not ours by that name: it stays', [await dropBill({ id: r.id, word: 'leo.2026-12-28' }, io), q.Bill.length], [{ ok: false, why: 'byhand' }, 1]); is('a name that only starts the same isn’t it', (await dropBill({ id: r.id, word: 'philip.2026-12-2' }, io)).ok, false)
  is('nothing paid: where it stands', await billsNow([r.id, '12345'], io), [{ id: r.id, total: 847.5, balance: 847.5 }, { id: '12345', gone: true, total: 0, balance: 0 }])
  q.Bill[0].Balance = 300; is('something’s paid on it: it stays, and an approval again leaves it as it is', [await dropBill({ id: r.id, word: 'philip.2026-12-28' }, io), (await writeBill(bill(po, { qbId: r.id, lines: [bill(po).lines[0]] }), io)).ok, q.Bill[0].TotalAmt], [{ ok: false, why: 'paid' }, true, 847.5])
  q.Bill[0].Balance = 0; q.Bill[0].LinkedTxn.push({ TxnId: '800', TxnType: 'BillPaymentCheck' }); q.BillPayment.push({ Id: '800', TxnDate: day(0) }); is('paid off: and on what day', await billsNow([r.id], io), [{ id: r.id, total: 847.5, balance: 0, paidOn: day(0) }]); is('paid there when it’s approved again: it says so', (await writeBill(bill(po, { qbId: r.id }), io)).paid) }
{ const { q, io, po } = await withPo(), r = await writeBill(bill(po), io); is('taken back before it’s paid: out', [await dropBill({ id: r.id, word: 'philip.2026-12-28' }, io), q.Bill.length, await dropBill({ id: r.id, word: 'philip.2026-12-28' }, io)], [{ ok: true }, 0, { ok: true }]) }
console.log(`${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0)
