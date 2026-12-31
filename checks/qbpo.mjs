/* an installer's PO into QuickBooks (src/lib/qbpo.ts), with a pretend QuickBooks that refuses what the real one refuses: a line on a product that isn't bought from a vendor, a
   job that's gone, a number that's used, "billable" where the plan has none, and that gives the same word the same answer. No screen, no network */
import { load } from './loadts.mjs'
const { writePo } = await load('lib/qbpo.ts')
let ok = 0, bad = 0
const is = (n, got, want) => { const y = typeof want === 'function' ? want(got) : JSON.stringify(got) === JSON.stringify(want); y ? ok++ : (bad++, console.log('✗', n, '\n   got ', JSON.stringify(got), '\n   want', typeof want === 'function' ? want.toString() : JSON.stringify(want))) }
class Err extends Error { constructor(code, msg, why = 'api') { super(msg); this.code = code; this.why = why } }
const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10)
/** the pretend one */
function books(o = {}) {
  const q = { calls: [], answers: new Map(), next: 900, Vendor: [], Customer: [], Item: [], Account: [], PurchaseOrder: [], Bill: [], Estimate: [], ...o }
  const find = (what, id) => q[what].find((x) => String(x.Id) === String(id))
  const check = (b) => {
    if (o.off) throw new Err('9334', 'Feature Not Supported Error · PurchaseOrder has to be enabled in Settings')
    for (const l of b.Line) {
      const d = l.ItemBasedExpenseLineDetail || l.AccountBasedExpenseLineDetail
      if (d.BillableStatus && o.nobill) throw new Err('6190', 'Requested entity/feature (Billable Expense) is not supported by QuickBooks per your subscription.')
      if (d.CustomerRef && !find('Customer', d.CustomerRef.value)) throw new Err('2500', 'Invalid Reference Id · Names element id not found')
      if (d.ItemRef && !find('Item', d.ItemRef.value)?.ExpenseAccountRef) throw new Err('6000', 'A business validation error has occurred while processing your request · Business Validation Error: You must select an account for this transaction.')
      if (d.ItemRef && Math.abs(d.Qty * d.UnitPrice - l.Amount) > 0.0050001) throw new Err('6070', 'Amount is not equal to UnitPrice * Qty')
    }
    if (!b.APAccountRef?.value) throw new Err('2020', 'Required param missing · APAccountRef')
  }
  const io = {
    fail: (why, d) => Object.assign(new Error(d), { why }), quote: (t) => `'${String(t).replace(/'/g, "\\'")}'`,
    query: async (sql) => {
      q.calls.push(sql); const [, what, rest = ''] = /^SELECT \* FROM (\w+)(?: WHERE (.*?))?(?: MAXRESULTS \d+)?$/.exec(sql) || []; if (!what) throw new Err('4000', 'Error parsing query')
      let list = q[what] || []; const eq = (k) => new RegExp(`${k} = '((?:[^'\\\\]|\\\\.)*)'`).exec(rest)?.[1]?.replace(/\\'/g, "'")
      if (/Active = true/.test(rest)) list = list.filter((x) => x.Active !== false); if (eq('Name')) list = list.filter((x) => x.Name.toLowerCase() === eq('Name').toLowerCase() && x.Active !== false); if (eq('AccountType')) list = list.filter((x) => x.AccountType === eq('AccountType'))
      const since = /TxnDate >= '([\d-]+)'/.exec(rest)?.[1]; if (since) list = list.filter((x) => (x.TxnDate || day(0)) >= since); return list.length ? { [what]: JSON.parse(JSON.stringify(list)) } : {}
    },
    api: async (m, path, body, opt = {}) => {
      const [, what, id] = path.split('/'), name = { vendor: 'Vendor', customer: 'Customer', purchaseorder: 'PurchaseOrder', estimate: 'Estimate' }[what]; q.calls.push(`${m} ${path}${opt.query?.requestid ? ' ' + opt.query.requestid : ''}`)
      if (m === 'GET') { const x = find(name, id); if (!x) throw new Err('610', 'Object Not Found'); return { [name]: JSON.parse(JSON.stringify(x)) } }
      const word = opt.query?.requestid; if (word && q.answers.has(word)) { const a = q.answers.get(word); if (a.err) throw a.err; return a.ok }
      const give = (f) => { try { const r = f(); if (word) q.answers.set(word, { ok: r }); return r } catch (e) { if (word) q.answers.set(word, { err: e }); throw e } }
      return give(() => {
        if (name === 'Vendor') { if ([...q.Vendor, ...q.Customer].some((v) => v.DisplayName === body.DisplayName)) throw new Err('6240', 'Duplicate Name Exists Error · The name supplied already exists.'); const v = { ...body, Id: String(q.next++), Active: true }; q.Vendor.push(v); return { Vendor: v } }
        check(body); if (body.Id) { const was = find('PurchaseOrder', body.Id); if (was.SyncToken !== body.SyncToken) throw new Err('5010', 'Stale Object Error'); Object.assign(was, body, { SyncToken: String(Number(was.SyncToken) + 1) }); return { PurchaseOrder: was } }
        if (body.DocNumber && q.PurchaseOrder.some((x) => x.DocNumber === body.DocNumber)) throw new Err('6140', 'Duplicate Document Number Error · You must specify a different number.')
        const po = { ...body, Id: String(q.next++), SyncToken: '0', TxnDate: day(0), TotalAmt: body.Line.reduce((n, l) => n + l.Amount, 0) }; q.PurchaseOrder.push(po); return { PurchaseOrder: po }
      })
    },
  }
  return { q, io }
}
const AP = { Id: '33', Name: 'Accounts Payable', AccountType: 'Accounts Payable' }, COGS = [{ Id: '70', Name: 'Tile and stone', AccountType: 'Cost of Goods Sold' }, { Id: '71', Name: 'Subcontractors', AccountType: 'Cost of Goods Sold' }]
const item = (Id, Name, buy, x = {}) => ({ Id, Name, FullyQualifiedName: Name, Type: 'Service', Active: true, ...(buy ? { ExpenseAccountRef: { value: '71' } } : {}), ...x })
const V = [{ Id: '11', DisplayName: 'Sample Stone Yard' }, { Id: '12', DisplayName: 'Philip Sample', PrimaryPhone: { FreeFormNumber: '(732) 555-0142' } }, { Id: '13', DisplayName: 'Phillip Other LLC' }]
const po = (x = {}) => ({ key: 'k1', vendorName: 'Philip Sample', customerId: '21', docNumber: 'PO-1055', note: 'From Tile OS · PO-1055 · 48 Harbor Lane', lines: [{ amount: 756, n: 126, itemName: 'Floor Tile Install', description: 'Master bath · Floor tile · 126 SF' }, { amount: 100, itemName: 'Design', description: 'Master bath · Design' }], ...x })
const base = () => ({ Vendor: structuredClone(V), Customer: [{ Id: '21', DisplayName: '48 Harbor Lane', Active: true }], Item: [item('1', 'Floor Tile Install', true), item('2', 'Design', false), item('3', 'Services', false), item('4', 'Labor', true)], Account: [AP, ...COGS] })
const lineOf = (l) => { const d = l.ItemBasedExpenseLineDetail; return [d ? d.ItemRef.value : `acct ${l.AccountBasedExpenseLineDetail.AccountRef.value}`, l.Amount, d?.Qty ?? null, (d || l.AccountBasedExpenseLineDetail).CustomerRef?.value ?? null] }

{ const { q, io } = books(base()), r = await writePo(po(), io)
  is('it goes in: his vendor, by his name', [r.ok, r.vendorId, r.doc], [true, '12', 'PO-1055'])
  is('a line on a product that can’t be on a PO goes on Labor; the rest on their own, the job on each', q.PurchaseOrder[0].Line.map(lineOf), [['1', 756, 126, '21'], ['4', 100, 1, '21']])
  is('its words say what it is', q.PurchaseOrder[0].Line[1].Description, 'Master bath · Design')
  is('one try was enough', q.calls.filter((c) => /^POST \/purchaseorder/.test(c)), ['POST /purchaseorder k1'])
  is('the products are read once, however many lines', q.calls.filter((c) => /FROM Item/.test(c)).length, 1)
  const again = await writePo(po({ qbId: r.id, vendorId: '12', lines: [{ amount: 800, itemName: 'Floor Tile Install', description: 'x' }] }), io)
  is('changed here, changed there: the same one', [again.ok, again.id === r.id, q.PurchaseOrder.length, q.PurchaseOrder[0].Line.length], [true, true, 1, 1])
  const shut = await writePo(po({ qbId: r.id, vendorId: '12', status: 'Closed' }), io); is('turned down: closed there', [shut.ok, q.PurchaseOrder[0].POStatus], [true, 'Closed']) }
{ const { q, io } = books({ ...base(), Item: [item('2', 'Design', false), item('3', 'Services', false)] }), r = await writePo(po(), io)
  is('nothing there can be on a PO: on the account for what installers cost', [r.ok, q.PurchaseOrder[0].Line.map(lineOf)], [true, [['acct 71', 756, null, '21'], ['acct 71', 100, null, '21']]]) }
{ const { q, io } = books({ ...base(), Item: [item('1', 'Floor Tile Install', false), item('5', 'Tile Setting', true), item('6', 'Demo', true), item('7', 'Thinset', true, { Type: 'NonInventory' })],
    PurchaseOrder: [{ Id: '501', SyncToken: '0', TxnDate: day(100), VendorRef: { value: '12' }, TotalAmt: 5, Line: [{ Amount: 5, ItemBasedExpenseLineDetail: { ItemRef: { value: '6' } } }] }, ...[1, 2, 3].map((n) => ({ Id: '60' + n, TxnDate: day(90), VendorRef: { value: '11' }, TotalAmt: 9, Line: [{ Amount: 9, ItemBasedExpenseLineDetail: { ItemRef: { value: '7' } } }] }))] }), r = await writePo(po(), io)
  is('no plain Labor: the one his own POs are on, never the store’s material', [r.ok, q.PurchaseOrder.at(-1).Line.map((l) => lineOf(l)[0])], [true, ['6', '6']]) }
{ const { q, io } = books({ ...base(), nobill: true }), r = await writePo(po(), io); is('no billable expenses on their plan: without it', [r.ok, 'BillableStatus' in q.PurchaseOrder[0].Line[0].ItemBasedExpenseLineDetail, lineOf(q.PurchaseOrder[0].Line[0])[3]], [true, false, '21'])
  is('each try has its own word (the same one gets the same no)', q.calls.filter((c) => /^POST \/purchaseorder/.test(c)), ['POST /purchaseorder k1', 'POST /purchaseorder k1.1']) }
{ const { q, io } = books({ ...base(), Customer: [{ Id: '21', DisplayName: 'x', Active: false }] }), r = await writePo(po(), io); is('its job isn’t there any more: in, on no job, and it says so', [r.ok, r.nojob, lineOf(q.PurchaseOrder[0].Line[0])[3]], [true, true, null]) }
{ const { q, io } = books({ ...base(), Estimate: [{ Id: '88', CustomerRef: { value: '21' } }] }), r = await writePo(po({ customerId: undefined, estId: '88' }), io); is('this device hasn’t read the estimate: the job off it', [r.ok, lineOf(q.PurchaseOrder[0].Line[0])[3]], [true, '21']) }
{ const { q, io } = books({ ...base(), PurchaseOrder: [{ Id: '700', SyncToken: '0', DocNumber: '1188', TxnDate: day(1), VendorRef: { value: '12' }, TotalAmt: 856, Line: [{ Amount: 856, ItemBasedExpenseLineDetail: { ItemRef: { value: '4' }, CustomerRef: { value: '21' } } }] }] }), r = await writePo(po(), io)
  is('made there by hand already: that one is its copy, not a second', [r.ok, r.id, r.doc, r.linked, q.PurchaseOrder.length], [true, '700', '1188', true, 1]) }
{ const by = (x) => books({ ...base(), PurchaseOrder: [{ Id: '700', SyncToken: '0', DocNumber: '1188', TxnDate: day(1), VendorRef: { value: '12' }, TotalAmt: 856, Line: [{ Amount: 856, ItemBasedExpenseLineDetail: { ItemRef: { value: '4' }, CustomerRef: { value: '21' } } }], ...x }] })
  for (const [n, x] of [['another job’s', { Line: [{ Amount: 856, ItemBasedExpenseLineDetail: { ItemRef: { value: '4' }, CustomerRef: { value: '22' } } }] }], ['another amount', { TotalAmt: 900 }], ['somebody else’s', { VendorRef: { value: '11' } }], ['another PO of ours', { PrivateNote: 'From Tile OS · PO-1054 · 48 Harbor Lane' }], ['one from long ago', { TxnDate: day(80) }]]) { const { q, io } = by(x), r = await writePo(po(), io); is(`${n} isn’t it: its own is made`, [r.ok, r.linked ?? false, q.PurchaseOrder.length], [true, false, 2]) } }
{ const { q, io } = books({ ...base(), PurchaseOrder: [{ Id: '700', SyncToken: '3', DocNumber: 'PO-1055', TxnDate: day(0), VendorRef: { value: '12' }, TotalAmt: 1, PrivateNote: 'From Tile OS · PO-1055 · 48 Harbor Lane', APAccountRef: { value: '33' }, Line: [] }] }), r = await writePo(po({ key: 'k2' }), io)
  is('made before, the answer lost: that one, brought up to date', [r.ok, r.id, q.PurchaseOrder.length, q.PurchaseOrder[0].Line.length], [true, '700', 1, 2]) }
{ const { q, io } = books({ ...base(), PurchaseOrder: [{ Id: '700', SyncToken: '3', DocNumber: 'PO-1055', TxnDate: day(200), VendorRef: { value: '11' }, TotalAmt: 1, Line: [] }] }), r = await writePo(po(), io); is('its number is used by another: a number of its own', [r.ok, /^PO-1055-/.test(r.doc), q.PurchaseOrder.length], [true, true, 2]) }
{ const { q, io } = books({ ...base(), Vendor: [V[0], { Id: '14', DisplayName: 'Marble by P', Mobile: { FreeFormNumber: '+1 732.555.0142' } }] }), r = await writePo(po({ vendorPhone: '7325550142' }), io); is('no such name: by his phone', [r.ok, r.vendorId], [true, '14']) }
{ const { io } = books({ ...base(), Vendor: [V[0], { Id: '14', DisplayName: 'Marble by P', PrimaryEmailAddr: { Address: 'Philip@example.com' } }] }), r = await writePo(po({ vendorEmail: 'philip@example.com' }), io); is('or by his email', [r.ok, r.vendorId], [true, '14']) }
{ const { q, io } = books({ ...base(), Vendor: [V[0], { Id: '13', DisplayName: 'Phillip Other LLC' }, { Id: '15', DisplayName: 'Aaron Plumbing' }] }), r = await writePo(po({ vendorName: 'Philip' }), io); is('nobody for sure: asked, the likely one first', [r.ok, r.why, r.vendors.map((v) => v.name), q.PurchaseOrder.length], [false, 'novendor', ['Phillip Other LLC', 'Aaron Plumbing', 'Sample Stone Yard'], 0])
  const n = await writePo(po({ newVendor: true, vendorPhone: '7325550142', vendorEmail: 'philip@example.com' }), io); is('he isn’t there: added, with his phone and email', [n.ok, q.Vendor.at(-1).DisplayName, q.Vendor.at(-1).PrimaryPhone.FreeFormNumber, q.Vendor.at(-1).PrimaryEmailAddr.Address], [true, 'Philip Sample', '7325550142', 'philip@example.com']) }
{ const { q, io } = books({ ...base(), Vendor: [V[0]], Customer: [{ Id: '21', DisplayName: '48 Harbor Lane', Active: true }, { Id: '30', DisplayName: 'Philip Sample', Active: true }] }), r = await writePo(po({ newVendor: true }), io); is('his name is a customer’s there: added as the installer', [r.ok, q.Vendor.at(-1).DisplayName], [true, 'Philip Sample (installer)']) }
{ const { io } = books({ ...base(), Vendor: [...V, { Id: '16', DisplayName: 'philip sample' }] }), r = await writePo(po(), io); is('two with his name: asked', [r.ok, r.why], [false, 'novendor']) }
{ const { io } = books({ ...base(), Vendor: V.map((v) => (v.Id === '13' ? { ...v, Active: false } : v)) }), r = await writePo(po({ vendorId: '13' }), io); is('the one matched before isn’t in use any more: looked for again', [r.ok, r.vendorId], [true, '12']) }
{ const { q, io } = books(base()), r = await writePo(po({ qbId: '404', status: 'Closed' }), io); is('closed here, gone there: nothing is made', [r.ok, q.PurchaseOrder.length], [true, 0]); const m = await writePo(po({ qbId: '404' }), io); is('changed here, deleted there: made again', [m.ok, m.id !== '404', q.PurchaseOrder.length], [true, true, 1]) }
{ const { q, io } = books({ ...base(), off: true }); let e; try { await writePo(po(), io) } catch (x) { e = x } is('purchase orders turned off there: said, tried once', [e?.code, q.calls.filter((c) => /^POST/.test(c)).length], ['9334', 1]) }
{ const { io } = books(base()); io.api = ((f) => async (m, path, ...a) => { if (m === 'POST') throw new TypeError('fetch failed'); return f(m, path, ...a) })(io.api); let e; try { await writePo(po(), io) } catch (x) { e = x } is('the line dropped: not tried again in a hurry', [e?.message, e?.code], ['fetch failed', undefined]) }
{ const { io } = books({ ...base(), Account: COGS }); let e; try { await writePo(po(), io) } catch (x) { e = x } is('no payable account: said', e?.why, 'noplace') }
/* (Dec 31, 17:04: "I pay 3.75 and then times 186 equals to 698. He put in just 698 instead of splitting it up") */
{ const { q, io } = books(base()), L = (x) => ({ itemName: 'Floor Tile Install', description: 'x', ...x }), full = (l) => { const d = l.ItemBasedExpenseLineDetail; return [d.Qty, d.UnitPrice, l.Amount] }
  const r = await writePo(po({ lines: [L({ amount: 697.5, n: 186, rate: 3.75 }), L({ amount: 698, n: 186, rate: 3.75 }), L({ amount: 700, n: 186, rate: 3.76 }), L({ amount: 100, n: 7 }), L({ amount: 50, n: 1, rate: 50 }), L({ amount: 40 }), L({ amount: 14.38, n: 12.5, rate: 1.15 })] }), io)
  is('how many × his rate, to the cent; a sum typed in: what one of them comes to', [r.ok, q.PurchaseOrder[0].Line.map(full)], [true, [[186, 3.75, 697.5], [186, 3.75269, 698], [186, 3.76344, 700], [7, 14.28571, 100], [1, 50, 50], [1, 40, 40], [12.5, 1.15, 14.38]]])
  const f = books(base()), post = f.io.api; f.io.api = async (m, path, body, o) => { if (m === 'POST' && body.Line?.some((l) => Math.round(l.ItemBasedExpenseLineDetail.UnitPrice * 100) !== l.ItemBasedExpenseLineDetail.UnitPrice * 100)) throw new Err('6070', 'Amount calculation incorrect in the request · Amount is not equal to UnitPrice * Qty'); return post(m, path, body, o) }
  const y = await writePo(po({ lines: [L({ amount: 700, n: 186, rate: 3.76 }), L({ amount: 756, n: 126, rate: 6 })] }), f.io); is('it won’t take one that fine: one, at the amount, the rest as they are', [y.ok, f.q.PurchaseOrder[0].Line.map(full)], [true, [[1, 700, 700], [126, 6, 756]]])
  const h = books(base()), send = h.io.api; h.io.api = async (m, path, body, o) => { if (m === 'POST' && body.Line?.some((l) => { const d = l.ItemBasedExpenseLineDetail; return Math.abs(d.Qty * d.UnitPrice - l.Amount) > 1e-6 })) throw new Err('6070', 'Amount is not equal to UnitPrice * Qty'); return send(m, path, body, o) }
  const w = await writePo(po({ lines: [L({ amount: 14.38, n: 12.5, rate: 1.15 }), L({ amount: 697.5, n: 186, rate: 3.75 })] }), h.io); is('it won’t round half a cent the way we do: that one is one, the rest as they are', [w.ok, h.q.PurchaseOrder[0].Line.map(full)], [true, [[1, 14.38, 14.38], [186, 3.75, 697.5]]]) }
{ const old = (x = {}, l = {}) => books({ ...base(), PurchaseOrder: [{ Id: '700', SyncToken: '2', DocNumber: 'PO-1055', TxnDate: day(1), VendorRef: { value: '12' }, POStatus: 'Open', PrivateNote: 'From Tile OS · PO-1055 · 48 Harbor Lane', APAccountRef: { value: '33' }, TotalAmt: 1070, Line: [{ Id: '1', Amount: 698, DetailType: 'ItemBasedExpenseLineDetail', ItemBasedExpenseLineDetail: { ItemRef: { value: '1' }, Qty: 1, UnitPrice: 698 } }, { Id: '2', Amount: 372, DetailType: 'ItemBasedExpenseLineDetail', ItemBasedExpenseLineDetail: { ItemRef: { value: '1' }, Qty: 1, UnitPrice: 372 }, ...l }], ...x }] })
  const two = { qbId: '700', tidy: true, vendorId: '12', lines: [{ amount: 697.5, n: 186, rate: 3.75, itemName: 'Floor Tile Install', description: 'a' }, { amount: 372.13, n: 114.5, rate: 3.25, itemName: 'Floor Tile Install', description: 'b' }] }
  const { q, io } = old(), r = await writePo(po(two), io); is('one that’s there with sums: its lines are written again, once', [r.ok, r.left, q.PurchaseOrder.length, q.PurchaseOrder[0].Line.map((l) => [l.ItemBasedExpenseLineDetail.Qty, l.ItemBasedExpenseLineDetail.UnitPrice, l.Amount])], [true, undefined, 1, [[186, 3.75, 697.5], [114.5, 3.25, 372.13]]])
  for (const [n, x, l] of [['made by hand there', { PrivateNote: '' }], ['closed', { POStatus: 'Closed' }], ['billed already', { LinkedTxn: [{ TxnId: '9', TxnType: 'Bill' }] }], ['changed there since', {}, { Amount: 400 }]]) { const b = old(x, l), y = await writePo(po(two), b.io); is(`${n}: left as it is`, [y.ok, y.left, b.q.PurchaseOrder[0].SyncToken], [true, true, '2']) }
  const g = books(base()), z = await writePo(po(two), g.io); is('it isn’t there any more: nothing is made', [z.ok, z.left, g.q.PurchaseOrder.length], [true, true, 0]) }
{ const { q, io } = books({ ...base(), PurchaseOrder: [{ Id: '700', SyncToken: '0', DocNumber: '1188', TxnDate: day(1), VendorRef: { value: '12' }, TotalAmt: 698, Line: [{ Amount: 698, ItemBasedExpenseLineDetail: { ItemRef: { value: '4' }, CustomerRef: { value: '21' } } }] }] }), r = await writePo(po({ lines: [{ amount: 697.5, n: 186, rate: 3.75, itemName: 'Labor', description: 'x' }] }), io); is('made there by hand in whole dollars: still the same one', [r.ok, r.id, r.linked], [true, '700', true]) }
{ const many = Array.from({ length: 1000 }, (_, i) => item('9' + i, 'Other ' + i, true)), { q, io } = books({ ...base(), Item: [...many, item('1', 'Floor Tile Install', true), item('4', 'Labor', true)] }); const f = io.query; io.query = async (s) => { const r = await f(s); return /FROM Item WHERE Active/.test(s) ? { Item: r.Item.slice(0, 1000) } : r }; const r = await writePo(po({ lines: [{ amount: 756, n: 126, itemName: 'Floor Tile Install', description: 'x' }] }), io); is('more than a thousand products: his is asked for by name', [r.ok, lineOf(q.PurchaseOrder[0].Line[0])[0]], [true, '1']) }
{ const { q, io } = books({ ...base(), Item: [item('1', 'Floor Tile Install', true, { FullyQualifiedName: 'Tile:Floor Tile Install' }), item('8', 'floor tile install', true)] }), r = await writePo(po({ lines: [{ amount: 756, itemName: 'Tile:Floor Tile Install', description: 'x' }] }), io); is('one under a category: by its whole name', [r.ok, lineOf(q.PurchaseOrder[0].Line[0])[0]], [true, '1']) }
console.log(`${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0)
