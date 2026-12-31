/* (Dec 31, 12:10, Jacob: "we should have an AI that you can talk to, like do this, do that, and it adjusts instead of having to
 * manually bulk edit… you're not gonna need any app, any buttons, everything is gonna be AI") An installer's PO, changed by saying it:
 * "all the floors at four dollars, no pay for the metals, and take off the laundry room". The company's AI only says which lines and
 * which numbers were meant; every sum is worked out here, the same way as Bulk edit's, so nothing on a PO is ever the AI's arithmetic.
 * It's done right away and said in one line, with Undo. Something not clear: what's sure is done, and one short question comes back.
 * No store and no screen here: it's tested on its own (potalkui draws it) */
import { fmtMoney } from '@/tileos/data/model'
import { areaParts } from '@/lib/estheads'
import { areasOf, bulkOn, isFloor, isWall, stoneOf, type BulkRow } from './pobulk'
import { jsonIn } from './reader'

/** a line that's not on the PO: taken off it (k), or never on one because nobody is paid for it (rule) */
export type Gone = { k?: string; rule?: string; item: string; room?: string; /** the line itself, the way it'd be back on it */ row?: BulkRow }
export type TalkOn = {
  /** whose PO, the job, and who looks it over first */ who: string; job: string; checker?: string
  rows: BulkRow[]; gone: Gone[]
  /** what the customer pays, and the most of it installers should get (a percent) */ sold?: number; limit?: number
  /** the company's kinds of work, for a line that's added */ items: { id: string; name: string; unit: string }[]
  /** what he gets for one of them */ rate: (itemId: string) => number
}
/** which lines: a whole group (kept to some areas), or one by one. By the codes the AI was given */
export type Which = { lines: string[]; of: string; in: string[]; not: string[] }
export type Op = Which & {
  op: 'rate' | 'pay' | 'percent' | 'sum' | 'qty' | 'less' | 'free' | 'off' | 'back' | 'add' | 'name' | 'undo' | 'show'
  /** the number that was said */ n?: number
  /** from now on, on every PO */ always?: boolean
  /** a line that's added (its area, how much, what for each or in all), a line's new words, what to open */
  area?: string; work?: string; qty?: number; unit?: string; rate?: number; pay?: number; to?: string
}
export type Turn = { me: boolean; text: string }
export type Heard = { ops: Op[]; ask: string; say: string }
export type TalkDone = {
  rows: BulkRow[]; /** the lines it touched (by place) */ hit: number[]; before: number; after: number
  /** what it did, in one line */ did: string
  /** prices said for a kind of work (0: no pay for it): his from now on, or only here? */ rates: { itemId: string; name: string; rate: number; always: boolean }[]
  /** what's said of a kind of work for every PO: never on one, or paid again */ rules: { key: string; to: boolean }[]
  /** taken off before, and back on it */ back: string[]
  undo: boolean; /** what to open */ show?: 'send' | 'check' | 'look'
  /** asked for something that isn't on it */ missed: boolean
}

const unitOf = (l: { qty: string }) => String(l.qty || '').replace(/^[\d,.\s]+/, '').trim()
const cash = (n: number) => fmtMoney(n, { cents: n % 1 !== 0 })
const two = (n: number) => Math.round(n * 100) / 100
const kindKey = (l: { itemId?: string; item: string }) => l.itemId || l.item.trim().toLowerCase()
const roomKey = (r?: string) => (r || '').trim().toLowerCase()
export const areaWord = (r?: string) => (r ? areaParts(r).name : 'The work')

/* ---------------- the PO, in codes: areas A1…, kinds of work K1…, lines 1…, what's not on it X1… ---------------- */
type Codes = { areas: { code: string; key: string; name: string; more: string; floor: string }[]; kinds: { code: string; key: string; name: string; stone?: boolean }[] }
export function codesOf(o: Pick<TalkOn, 'rows' | 'gone'>): Codes {
  const all = [...o.rows, ...o.gone.map((g) => g.row).filter((x): x is BulkRow => !!x)]
  const areas = areasOf(all).map((a, i) => { const p = a.room ? areaParts(a.room) : { name: 'The work', more: '' }; return { code: `A${i + 1}`, key: roomKey(a.room), name: p.name, more: p.more, floor: a.floor } })
  const kinds = new Map<string, string>()
  all.forEach((l) => { if (l.item.trim() && !kinds.has(kindKey(l))) kinds.set(kindKey(l), l.item.trim()) })
  const stones = Array.from(new Set(all.map(stoneOf).filter(Boolean)))
  return { areas, kinds: [...[...kinds].map(([key, name], i) => ({ code: `K${i + 1}`, key, name })), ...stones.map((x, i) => ({ code: `S${i + 1}`, key: x, name: `everything that’s ${x.toLowerCase()}`, stone: true }))] }
}
const isKind = (k: Codes['kinds'][number], l: BulkRow) => (k.stone ? stoneOf(l) === k.key : kindKey(l) === k.key)

/** what the AI is asked: the PO in codes, what can be done, and what was said */
export function talkPrompt(o: TalkOn, turns: Turn[], words: string): string {
  const c = codesOf(o), sum = (ls: BulkRow[]) => ls.reduce((n, l) => n + (l.amount || 0), 0)
  const sf = (ls: BulkRow[]) => { const n = two(ls.filter((l) => /\bSF\b/i.test(l.qty)).reduce((k, l) => k + (l.n || 0), 0)); return n ? `, ${n.toLocaleString('en-US')} SF` : '' }
  const line = (l: BulkRow) => {
    const mark = isFloor(l) ? ' [floor]' : isWall(l) ? ' [wall]' : '', note = [l.note, l.about].filter(Boolean).join('. ').replace(/\s+/g, ' ').slice(0, 90)
    return `${l.item || '(no words yet)'}${mark}${note ? ` (${note})` : ''}: ${l.qty || 'no quantity'}${l.free && !l.amount ? ', no pay' : `${l.rate ? ` x ${cash(l.rate)}` : ''} = ${l.amount ? cash(l.amount) : 'no price yet'}`}`
  }
  const all = sum(o.rows), pct = o.sold && all ? Math.round((all / o.sold) * 100) : 0
  const group = (code: string, name: string, ls: BulkRow[]) => `${code} ${name}: ${ls.length} ${ls.length === 1 ? 'line' : 'lines'}${sf(ls)}, ${cash(sum(ls))}`
  return [
    `You help Cobblestone, a tile installation company, change an installer’s purchase order by talking. It says what ${o.who} is paid for each line of work on one job, "${o.job}". Someone in the office says what to change. It was said out loud, so a word may be heard wrong: take it the way it makes sense for this PO ("for dollars" is "4 dollars", "nitches" is "niches", "medals" is "metals").`,
    'You only say WHICH lines and WHICH numbers were meant. The app does all the arithmetic, so never work out a price, a quantity or a total yourself.',
    '',
    'THE PO NOW. An area starts with its code (A1), a line with its number:',
    ...c.areas.flatMap((a) => { const ls = o.rows.map((l, i) => ({ l, i })).filter((x) => roomKey(x.l.room) === a.key); return ls.length ? [`${a.code} ${a.name}${a.more ? ` (${a.more})` : ''}${a.floor ? `, ${a.floor}` : ''}: ${cash(sum(ls.map((x) => x.l)))}`, ...ls.map((x) => `  ${x.i + 1}. ${line(x.l)}`)] : [] }),
    '',
    'KINDS OF WORK ON IT:',
    group('floors', 'every line marked [floor]', o.rows.filter(isFloor)),
    group('walls', 'every line marked [wall]', o.rows.filter(isWall)),
    ...c.kinds.map((k) => ({ k, ls: o.rows.filter((l) => isKind(k, l)) })).filter((x) => x.ls.length).map((x) => group(x.k.code, x.k.name, x.ls)),
    `all everything: ${o.rows.length} lines, ${cash(all)}${o.sold ? `. That is ${pct}% of the ${cash(o.sold)} estimate${o.limit ? ` (installers should get ${o.limit}% at most)` : ''}` : ''}`,
    ...(o.gone.length ? ['', 'NOT ON THE PO, can be put back:', ...o.gone.map((g, i) => `  X${i + 1}. ${g.item}${g.room ? `, ${areaWord(g.room)}` : ''}`)] : []),
    '',
    'WHAT YOU CAN DO, in the order it should happen:',
    `{"op":"rate", WHICH, "to":4}  his price for each unit (each SF, LF or piece) is $4`,
    `{"op":"pay", WHICH, "to":500}  he gets $500 for that line in all`,
    `{"op":"percent", WHICH, "by":-5}  his pay 5 percent down (5: up)`,
    `{"op":"sum", WHICH, "to":8000}  those lines together come to $8,000 ("make the whole PO 8,000", "bring the master bath to 2,500")`,
    `{"op":"qty", WHICH, "to":120}  how much of it there is`,
    `{"op":"less", WHICH, "by":10}  the square feet 10 percent down (-10: up)`,
    `{"op":"free", WHICH}  it stays on the PO with no pay ("we don’t pay for the metals", "metals included")`,
    `{"op":"off", WHICH}  taken off the PO ("take off", "remove", "delete", "without the laundry room")`,
    `{"op":"back", "lines":["X1"]}  put back on it`,
    `{"op":"add", "area":"A2", "work":"Niche Install", "qty":2, "unit":"", "rate":100}  one more line. "rate" for each, or "pay" for all of it. "area" is a code, a new area’s name, or "". Leave out what wasn’t said`,
    `{"op":"name", WHICH, "to":"Floor tile, herringbone"}  a line’s words`,
    `{"op":"undo"}  back to how it was before your last change`,
    `{"op":"show", "what":"send"}  opens the window to send it to ${o.who} ("send it").${o.checker ? ` "check": to send it to ${o.checker} first.` : ''} "look": to see what ${o.who} will see`,
    'Said for every job from now on ("from now on", "always", "never pay for it"): add "always":true to rate, free or off.',
    '',
    'WHICH is one of these:',
    '- a whole group: "of":"all", "floors", "walls" or a kind’s code like "K3". With "in":["A2","A5"] only in those areas. With "not":[7,"K4","A3"] everything but those.',
    '- a whole area: "in":["A2"].',
    '- single lines: "lines":[3,8].',
    'Use a group whenever a whole group was meant: it never misses a line. "The floors" are the lines marked [floor] and "the walls" the ones marked [wall]. A shower floor, a niche or a backsplash is a kind of its own.',
    '',
    'HOW TO READ IT:',
    '- Do only what was said, all of it. Two things said are two steps.',
    '- "Four fifty" for a price per square foot is 4.50. "Five and a half" is 5.50. The prices on the PO show what makes sense.',
    '- "Everything at 5" for a price means the floors and the walls, not the niches or the pieces, unless they were named.',
    '- An answer to your question goes with what was said before it.',
    '- Not sure which lines, or no number was said and it’s needed: do what you’re sure of, and ask ONE short plain question in "ask".',
    '- Asked something ("how much is the master bath?", "what does he get for walls?"): answer in "say" in a few words, only with numbers written above.',
    '- Something this PO can’t do (another job, calling someone, two installers on it): say so in "say", in one short sentence.',
    '- In "ask" and "say" never use codes or line numbers. Say "the master bathroom", not "A2". No dashes.',
    'Answer with JSON only: {"do":[...],"ask":"","say":""}',
    ...(turns.length ? ['', 'SAID BEFORE:', ...turns.slice(-8).map((t) => `${t.me ? 'The office' : 'You'}: ${t.text}`)] : []),
    '',
    `THE OFFICE SAYS NOW: """${words.trim().slice(0, 4000)}"""`,
  ].join('\n')
}

/* ---------------- its answer, read ---------------- */
const OPS = ['rate', 'pay', 'percent', 'sum', 'qty', 'less', 'free', 'off', 'back', 'add', 'name', 'undo', 'show']
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '')
const numOf = (v: unknown): number | undefined => { const t = str(v).replace(/[$,%\s]/g, ''), n = Number(t); return t && isFinite(n) ? n : undefined }
const codes = (v: unknown): string[] => (Array.isArray(v) ? v : v === undefined || v === null || v === '' ? [] : [v]).map(str).filter(Boolean)
/* never a code or a dash in what's said to him */
const said = (v: unknown) => str(v).replace(/\s*[—–]\s*/g, ', ').replace(/\s*\((?:[AKXS]?\d+(?:,\s*)?)+\)/g, '').slice(0, 300)
export function readTalk(text: string): Heard {
  const j = jsonIn(text) || {}, list = Array.isArray(j) ? j : Array.isArray(j.do) ? j.do : j.op ? [j] : []
  const ops = (list as any[]).flatMap((x): Op[] => {
    const op = str(x?.op).toLowerCase() as Op['op']
    if (!OPS.includes(op)) return []
    const n = numOf(x.to ?? x.by ?? x.n ?? x.value), of = str(x.of)
    const o: Op = { op, lines: codes(x.lines ?? x.line), of, in: codes(x.in), not: codes(x.not), ...(n !== undefined ? { n } : {}), ...(x.always === true ? { always: true } : {}) }
    if (op === 'add') { const work = str(x.work).slice(0, 200); return work ? [{ ...o, area: str(x.area), work, qty: numOf(x.qty), unit: str(x.unit), rate: numOf(x.rate), pay: numOf(x.pay) }] : [] }
    if (op === 'name') return str(x.to) ? [{ ...o, to: str(x.to).slice(0, 200) }] : []
    if (op === 'show') return ['send', 'check', 'look'].includes(str(x.what)) ? [{ ...o, to: str(x.what) }] : []
    /* a number that isn't there, or can't be: not done */
    if (['rate', 'pay', 'sum', 'qty'].includes(op) && !(n !== undefined && n >= 0 && n < 10_000_000)) return []
    if (op === 'percent' && !(n && n >= -100 && n <= 500)) return []
    if (op === 'less' && !(n && n <= 100 && n >= -500)) return []
    return [o]
  })
  return { ops, ask: said(j.ask), say: said(j.say) }
}

/* ---------------- done, on the lines ---------------- */
type W = { code: string; l: BulkRow; hit: boolean }
const some = (n: number) => (n >= 100 ? Math.round(n) : Math.round(n * 10) / 10)
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
export function doTalk(o: TalkOn, ops: Op[]): TalkDone {
  const c = codesOf(o), before = o.rows.reduce((n, l) => n + (l.amount || 0), 0)
  let w: W[] = o.rows.map((l, i) => ({ code: String(i + 1), l, hit: false }))
  const did: string[] = [], back: string[] = [], rates = new Map<string, TalkDone['rates'][number]>(), rules: TalkDone['rules'] = []
  let undo = false, show: TalkDone['show'], missed = false
  const areaBy = (x: string) => c.areas.find((a) => a.code.toLowerCase() === x.toLowerCase()) || c.areas.find((a) => a.name.toLowerCase() === x.toLowerCase()) || c.areas.find((a) => a.key && a.key === x.toLowerCase())
  const kindBy = (x: string) => c.kinds.find((k) => k.code.toLowerCase() === x.toLowerCase()) || c.kinds.find((k) => k.name.toLowerCase() === x.toLowerCase())
  /** the lines meant. A group: by what the lines are, never by how many the AI counted */
  const at = (p: Which): W[] => {
    const out = (x: W) => p.not.some((n) => { if (n.toUpperCase() === x.code) return true; if (/^\d+$/.test(n)) return false; const a = areaBy(n), k = kindBy(n); return a ? roomKey(x.l.room) === a.key : k ? isKind(k, x.l) : /^floors$/i.test(n) ? isFloor(x.l) : /^walls$/i.test(n) ? isWall(x.l) : false })
    if (p.lines.length) return w.filter((x) => p.lines.some((n) => n.toUpperCase() === x.code) && !out(x))
    const rooms = p.in.map(areaBy)
    if (!p.of && !p.in.length) return []
    /* an area or a kind that isn't there: nothing, not everything */
    if (rooms.some((r) => !r)) return []
    const of = p.of.toLowerCase(), kind = kindBy(p.of), mine = (l: BulkRow) => (!of || of === 'all' ? true : of === 'floors' || of === 'floor' ? isFloor(l) : of === 'walls' || of === 'wall' ? isWall(l) : kind ? isKind(kind, l) : false)
    return w.filter((x) => mine(x.l) && (!rooms.length || rooms.some((r) => r!.key === roomKey(x.l.room))) && !out(x))
  }
  /** and what they're called: "All floors", "Niche Install in 3 areas", "Laundry room" */
  const name = (xs: W[], p: Which): string => {
    const rooms = Array.from(new Set(xs.map((x) => roomKey(x.l.room)))), room = areaWord(xs[0].l.room), kinds = Array.from(new Set(xs.map((x) => kindKey(x.l)))), here = p.in.length ? (rooms.length === 1 ? ` in ${room}` : ` in ${rooms.length} areas`) : ''
    const all = !p.not.length && !p.lines.length, of = p.of.toLowerCase()
    if (all && of === 'all' && !p.in.length) return 'Everything'
    if (all && !of && p.in.length) return rooms.length === 1 ? room : p.in.length === 2 ? `${room} and ${areaWord(xs.find((x) => roomKey(x.l.room) !== rooms[0])!.l.room)}` : `${rooms.length} areas`
    if (/^floors?$/.test(of)) return `${here ? 'Floors' : 'All floors'}${here}${p.not.length ? ' but some' : ''}`
    if (/^walls?$/.test(of)) return `${here ? 'Walls' : 'All walls'}${here}${p.not.length ? ' but some' : ''}`
    if (kinds.length === 1) { const every = w.filter((x) => kindKey(x.l) === kinds[0]).length; return `${xs[0].l.item}${xs.length === every && every > 1 ? '' : rooms.length === 1 && xs[0].l.room ? `, ${room}` : xs.length > 1 ? ` in ${rooms.length} areas` : ''}` }
    return `${plural(xs.length, 'line')}${rooms.length === 1 && xs[0].l.room ? ` in ${room}` : ''}`
  }
  const put = (xs: W[], f: (l: BulkRow) => BulkRow) => { xs.forEach((x) => { const l = f(x.l); if (l !== x.l) { x.l = l; x.hit = true } }) }
  const bulk = (xs: W[], how: 'rate' | 'percent' | 'less', v: number, own: boolean) => { const set = new Set(xs), d = bulkOn(w.map((x) => x.l), (_l, i) => set.has(w[i]), how, v, own); d.hit.forEach((i) => { w[i].l = d.rows[i]; w[i].hit = true }); return d.hit.length }
  const keep = (xs: W[], rate: number, always?: boolean) => xs.forEach((x) => { if (x.l.itemId) rates.set(x.l.itemId, { itemId: x.l.itemId, name: x.l.item, rate, always: !!always }) })
  const paid = (l: BulkRow): BulkRow => { const { free: _f, ...r } = l; return r }
  for (const p of ops) {
    if (p.op === 'undo') { undo = true; continue }
    if (p.op === 'show') { show = p.to as TalkDone['show']; continue }
    if (p.op === 'add') {
      const it = o.items.find((i) => i.name.toLowerCase() === p.work!.toLowerCase()) || (kindBy(p.work!) && o.items.find((i) => i.id === kindBy(p.work!)!.key)), a = p.area ? areaBy(p.area) : undefined, like = a && w.find((x) => roomKey(x.l.room) === a.key)?.l
      const n = p.qty || (p.pay ? undefined : 1), u = p.unit || (it && !/^(?:EA|LS|pc)$/i.test(it.unit) ? it.unit : ''), rate = p.rate ?? (p.pay ? undefined : it ? o.rate(it.id) || undefined : undefined)
      const amount = p.pay ?? (n && rate ? Math.round(n * rate) : 0), room = like?.room || (a ? c.areas.find((x) => x.code === a.code)!.name : /^A\d+$/i.test(p.area || '') ? '' : p.area || '')
      const l: BulkRow = { item: it?.name || p.work!, ...(it ? { itemId: it.id } : {}), n, qty: n ? `${n.toLocaleString('en-US')}${u ? ` ${u}` : ''}` : '', ...(rate || (p.pay && n) ? { rate: rate || two(p.pay! / n!) } : {}), amount, ...(room ? { room } : {}), ...(like?.floor ? { floor: like.floor } : {}) }
      const last = room ? w.map((x) => roomKey(x.l.room)).lastIndexOf(roomKey(room)) : -1
      w.splice(last < 0 ? w.length : last + 1, 0, { code: `N${w.length}`, l, hit: true })
      did.push(`added ${n && n > 1 ? `${n.toLocaleString('en-US')} ` : ''}${l.item}${room ? `, ${areaWord(room)}` : ''}`)
      continue
    }
    if (p.op === 'back') {
      const gs = o.gone.map((g, i) => ({ g, code: `X${i + 1}` })).filter((x) => p.lines.some((n) => n.toUpperCase() === x.code) || (!p.lines.length && (p.of || p.in.length) && (!p.of || /^all$/i.test(p.of) || (kindBy(p.of) && kindKey({ itemId: x.g.row?.itemId || x.g.rule, item: x.g.item }) === kindBy(p.of)!.key)) && (!p.in.length || p.in.some((r) => areaBy(r)?.key === roomKey(x.g.room)))))
      if (!gs.length) { missed = true; continue }
      gs.forEach(({ g, code }) => {
        if (g.rule) rules.push({ key: g.rule, to: false })
        else if (g.k && g.row && !w.some((x) => x.code === code)) { back.push(g.k); const last = w.map((x) => roomKey(x.l.room)).lastIndexOf(roomKey(g.room)); w.splice(last < 0 ? w.length : last + 1, 0, { code, l: g.row, hit: true }) }
      })
      did.push(gs.length === 1 ? `${gs[0].g.item} is back` : `${plural(gs.length, 'line')} back on it`)
      continue
    }
    const xs = at(p)
    if (!xs.length) { missed = true; continue }
    const who = name(xs, p), own = !!p.lines.length || !!kindBy(p.of), n = p.n || 0
    if (p.op === 'rate' && !n) { put(xs, (l) => ({ ...paid(l), rate: undefined, amount: 0, free: true })); keep(xs, 0, p.always); did.push(`no pay for ${who}`) }
    else if (p.op === 'rate') {
      /* (a line with no quantity: that's what he gets for it) */
      const bare = xs.filter((x) => !x.l.n), many = xs.filter((x) => x.l.n)
      put(bare, (l) => (l.free && !own ? l : { ...paid(l), amount: Math.round(n) }))
      if (!bulk(many, 'rate', n, own) && !bare.length) { missed = true; continue }
      keep(many.filter((x) => x.hit), two(n), p.always); did.push(`${who} at ${cash(two(n))}${p.always ? ' from now on' : ''}`)
    } else if (p.op === 'pay') { put(xs, (l) => (n ? { ...paid(l), amount: Math.round(n), rate: l.n ? two(n / l.n) || undefined : undefined } : { ...paid(l), rate: undefined, amount: 0, free: true })); did.push(n ? `${who}: ${cash(Math.round(n))}${xs.length > 1 ? ' each' : ''}` : `no pay for ${who}`) }
    else if (p.op === 'percent') { if (!bulk(xs, 'percent', n, own)) { missed = true; continue } did.push(`${who} ${Math.abs(n)}% ${n < 0 ? 'less' : 'more'}`) }
    else if (p.op === 'sum') {
      const has = xs.filter((x) => x.l.amount > 0), now = has.reduce((k, x) => k + x.l.amount, 0), to = Math.round(n)
      if (!now) { missed = true; continue }
      put(has, (l) => { const amount = Math.max(1, Math.round((l.amount * to) / now)); return { ...l, amount, rate: l.n ? two(amount / l.n) || undefined : l.rate } })
      /* to the dollar: what the rounding left is on the biggest line */
      const off = to - has.reduce((k, x) => k + x.l.amount, 0), big = has.reduce((a, b) => (b.l.amount > a.l.amount ? b : a))
      if (off) put([big], (l) => { const amount = Math.max(0, l.amount + off); return { ...l, amount, rate: l.n ? two(amount / l.n) || undefined : l.rate } })
      did.push(who === 'Everything' ? `the PO comes to ${cash(to)}` : `${who} comes to ${cash(to)}`)
    } else if (p.op === 'qty') { put(xs, (l) => { const u = unitOf(l); return { ...l, n: n || undefined, qty: n ? `${n.toLocaleString('en-US')}${u ? ` ${u}` : ''}` : '', amount: n && l.rate ? Math.round(n * l.rate) : l.amount } }); did.push(`${who}: ${n.toLocaleString('en-US')}${unitOf(xs[0].l) ? ` ${unitOf(xs[0].l)}` : ''}`) }
    else if (p.op === 'less') {
      if (n > 0) { if (!bulk(xs, 'less', n, own)) { missed = true; continue } } else put(xs.filter((x) => x.l.n && (own || /\bSF\b/i.test(x.l.qty))), (l) => { const q = some(l.n! * (1 - n / 100)), u = unitOf(l); return { ...l, n: q, qty: `${q.toLocaleString('en-US')}${u ? ` ${u}` : ''}`, amount: l.rate ? Math.round(q * l.rate) : Math.round(l.amount * (1 - n / 100)) } })
      did.push(`${who}: ${Math.abs(n)}% ${n > 0 ? 'less' : 'more'} square feet`)
    } else if (p.op === 'free') { put(xs, (l) => (l.free && !l.amount ? l : { ...paid(l), rate: undefined, amount: 0, free: true })); keep(xs, 0, p.always); did.push(`no pay for ${who}${p.always ? ' from now on' : ''}`) }
    else if (p.op === 'off') {
      if (p.always) Array.from(new Set(xs.map((x) => x.l.itemId || `d:${x.l.item.toLowerCase().slice(0, 60)}`))).forEach((key) => rules.push({ key, to: true }))
      const gone = new Set(xs); w = w.filter((x) => !gone.has(x)); did.push(`${who} ${/^(?:All |Everything|\d+ lines|\d+ areas)/.test(who) ? 'taken off' : 'is off'}${p.always ? ', on every PO' : ''}`)
    } else if (p.op === 'name') { put(xs, (l) => ({ ...l, item: p.to! })); did.push(`now “${p.to}”`) }
  }
  const rows = w.map((x) => x.l), after = rows.reduce((n, l) => n + (l.amount || 0), 0), diff = after - before
  const words = did.map((x, i) => (i ? x.replace(/^(All|Everything|Floors|Walls)\b/, (m) => m.toLowerCase()) : x.charAt(0).toUpperCase() + x.slice(1))).join(', ')
  return {
    rows, hit: w.map((x, i) => (x.hit ? i : -1)).filter((i) => i >= 0), before, after,
    did: words ? `${words}.${diff ? ` ${fmtMoney(Math.abs(diff))} ${diff < 0 ? 'less' : 'more'}.` : ''}` : '',
    rates: [...rates.values()], rules, back, undo, ...(show ? { show } : {}), missed,
  }
}
/** names the mic is likely to hear, so they're spelled right */
export const talkHint = (o: Pick<TalkOn, 'rows' | 'gone' | 'who'>): string => { const c = codesOf(o); return [o.who, ...c.kinds.filter((k) => !k.stone).map((k) => k.name), ...c.areas.map((a) => a.name), 'metals', 'niches', 'saddles', 'square feet', 'take off', 'percent'].join(', ').slice(0, 700) }
