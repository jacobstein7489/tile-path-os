/* (Dec 30, Jacob: "are we going to connect all emails? So, for example, quantity sheets") A quantity sheet is often an Excel file, and the
 * AI reads pictures: its rows are drawn as pages, the way they'd print. Nobody has to save it as a PDF first. No package for it: an .xlsx
 * is a zip of small XML files, and a browser opens both by itself. It can come from anyone, so nothing in it is run and nothing is
 * fetched: words and numbers only, and never more than a few hundred rows */
export const isSheet = (f: { name: string; type: string }) => /\.(xlsx|xlsm|csv)$/i.test(f.name) || /spreadsheetml|text\/csv/i.test(f.type)
/** an Excel from before 2007: it's another kind of file altogether */
export const isOldSheet = (f: { name: string; type: string }) => /\.xls$/i.test(f.name) || (/ms-excel/i.test(f.type) && !isSheet(f))
export type Grid = { name: string; rows: string[][] }
const ROWS = 600, COLS = 40, MOST = 30_000_000

/* ---------------- opening it ---------------- */
async function inflate(raw: Uint8Array): Promise<Uint8Array> {
  const r = new Blob([raw as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts: Uint8Array[] = []
  let n = 0
  for (;;) {
    const { done, value } = await r.read()
    if (done) break
    n += value.length
    if (n > MOST) { void r.cancel(); throw new Error('too big') }
    parts.push(value)
  }
  const out = new Uint8Array(n)
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}
/** the files in a zip that are wanted, as words */
async function unzip(buf: ArrayBuffer): Promise<(name: string) => Promise<string>> {
  const d = new DataView(buf), u = new Uint8Array(buf), at = new Map<string, { how: number; from: number; size: number }>()
  let e = u.length - 22
  while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--
  if (e < 0) throw new Error('not a zip')
  let p = d.getUint32(e + 16, true)
  for (let i = d.getUint16(e + 10, true); i > 0 && p + 46 <= u.length && d.getUint32(p, true) === 0x02014b50; i--) {
    const nl = d.getUint16(p + 28, true), head = d.getUint32(p + 42, true)
    at.set(new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl)).replace(/\\/g, '/'), { how: d.getUint16(p + 10, true), size: d.getUint32(p + 20, true), from: head + 30 + d.getUint16(head + 26, true) + d.getUint16(head + 28, true) })
    p += 46 + nl + d.getUint16(p + 30, true) + d.getUint16(p + 32, true)
  }
  return async (name) => { const f = at.get(name); if (!f) return ''; const raw = u.subarray(f.from, f.from + f.size); return new TextDecoder().decode(f.how === 0 ? raw : await inflate(raw)) }
}
const xml = (t: string) => new DOMParser().parseFromString(t, 'application/xml')
const all = (e: Element | Document, tag: string) => Array.from(e.getElementsByTagNameNS('*', tag))
/** its words, without the small print over them (Japanese sheets) */
const wordsIn = (e: Element) => all(e, 't').filter((t) => (t.parentNode as Element | null)?.localName !== 'rPh').map((t) => t.textContent || '').join('')
const colOf = (ref: string) => [...(/^[A-Z]+/.exec(ref)?.[0] || 'A')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1

/** a number the way the sheet shows it, near enough: a date is a date, a percent is a percent, no long tails */
function shown(v: string, fmt: string): string {
  const n = Number(v)
  if (!v || !Number.isFinite(n)) return v
  if (fmt === 'date' && n > 0 && n < 100_000) { const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 864e5); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}/${d.getUTCFullYear()}` }
  if (fmt === 'pct') return `${Math.round(n * 1000) / 10}%`
  return String(Math.round(n * 100) / 100)
}
/** what each style is: a date, a percent, or just a number */
function stylesOf(t: string): string[] {
  if (!t) return []
  const d = xml(t), own = new Map(all(d, 'numFmt').map((x) => [x.getAttribute('numFmtId') || '', (x.getAttribute('formatCode') || '').replace(/"[^"]*"|\\.|\[[^\]]*\]/g, '')]))
  const xfs = all(d, 'cellXfs')[0]
  return xfs ? all(xfs, 'xf').map((x) => { const id = x.getAttribute('numFmtId') || '0', n = Number(id), code = own.get(id) || ''; return (n >= 14 && n <= 22) || /[dy]/i.test(code) ? 'date' : n === 9 || n === 10 || /%/.test(code) ? 'pct' : '' }) : []
}
/** every sheet in it that isn't hidden, as rows of words */
export async function gridsOf(f: File): Promise<Grid[]> {
  if (/\.csv$/i.test(f.name) || /text\/csv/i.test(f.type)) return [{ name: '', rows: tidy(csv(await f.text())) }].filter((g) => g.rows.length)
  const get = await unzip(await f.arrayBuffer()), book = xml(await get('xl/workbook.xml')), rels = new Map(all(xml(await get('xl/_rels/workbook.xml.rels')), 'Relationship').map((r) => [r.getAttribute('Id') || '', (r.getAttribute('Target') || '').replace(/^\/?(xl\/)?/, 'xl/')]))
  const said = await get('xl/sharedStrings.xml'), strings = said ? all(xml(said), 'si').map(wordsIn) : [], styles = stylesOf(await get('xl/styles.xml')), out: Grid[] = []
  for (const sh of all(book, 'sheet')) {
    if (/hidden/i.test(sh.getAttribute('state') || '')) continue
    const id = sh.getAttribute('r:id') || Array.from(sh.attributes).find((a) => a.localName === 'id')?.value || '', t = await get(rels.get(id) || '')
    if (!t) continue
    const rows: string[][] = []
    for (const r of all(xml(t), 'row').slice(0, ROWS)) {
      if (r.getAttribute('hidden') === '1') continue
      const row: string[] = []
      let next = 0
      for (const c of all(r, 'c')) {
        const k = c.getAttribute('r') ? colOf(c.getAttribute('r')!) : next, type = c.getAttribute('t') || '', v = all(c, 'v')[0]?.textContent || ''
        next = k + 1
        if (k >= COLS) continue
        row[k] = (type === 's' ? strings[Number(v)] || '' : type === 'inlineStr' ? wordsIn(c) : type === 'b' ? (v === '1' ? 'Yes' : 'No') : type === 'e' ? '' : type === 'str' ? v : shown(v, styles[Number(c.getAttribute('s') || 0)] || '')).trim()
      }
      rows.push(Array.from(row, (x) => x || ''))
    }
    const clean = tidy(rows)
    if (clean.length) out.push({ name: sh.getAttribute('name') || '', rows: clean })
  }
  return out
}
function csv(t: string): string[][] {
  const out: string[][] = [[]], sep = (t.split('\n')[0].match(/;/g)?.length || 0) > (t.split('\n')[0].match(/,/g)?.length || 0) ? ';' : /\t/.test(t.split('\n')[0]) ? '\t' : ','
  let cell = '', q = false
  const end = () => { out[out.length - 1].push(cell.trim()); cell = '' }
  for (let i = 0; i < t.length && out.length <= ROWS; i++) {
    const c = t[i]
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++ } else q = false } else cell += c }
    else if (c === '"') q = true
    else if (c === sep) end()
    else if (c === '\n') { end(); out.push([]) }
    else if (c !== '\r' && c !== '\ufeff') cell += c
  }
  end()
  return out
}
/** without the empty rows and the empty columns */
function tidy(rows: string[][]): string[][] {
  const full = rows.filter((r) => r.some(Boolean)), wide = Math.min(COLS, Math.max(0, ...full.map((r) => r.length))), keep = Array.from({ length: wide }, (_, k) => k).filter((k) => full.some((r) => r[k]))
  return full.map((r) => keep.map((k) => r[k] || ''))
}

/* ---------------- drawing it ---------------- */
const SIDE = 1568, PAD = 40, LINE = 26, FONT = 19
export async function sheetPages(f: File, max: number): Promise<Blob[]> {
  const out: Blob[] = [], face = '-apple-system, "Segoe UI", Roboto, Arial, sans-serif', m = document.createElement('canvas').getContext('2d')!
  for (const g of await gridsOf(f)) {
    if (out.length >= max) break
    m.font = `${FONT}px ${face}`
    const n = g.rows[0]?.length || 0, widest = Array.from({ length: n }, (_, k) => Math.min(460, Math.max(56, ...g.rows.map((r) => m.measureText(r[k]).width + 22)))), sum = widest.reduce((a, b) => a + b, 0), room = SIDE - PAD * 2
    /* too wide for a page: the columns with the most words give way, down to what a word needs */
    const least = Array.from({ length: n }, (_, k) => Math.min(widest[k], Math.max(56, ...g.rows.map((r) => Math.max(0, ...r[k].split(/\s+/).map((w) => m.measureText(w).width + 22))))))
    const spare = widest.map((w, k) => w - least[k]), give = Math.min(1, Math.max(0, sum - room) / Math.max(1, spare.reduce((a, b) => a + b, 0))), cols = widest.map((w, k) => w - spare[k] * give), all1 = cols.reduce((a, b) => a + b, 0), scale = Math.min(1, room / all1)
    const wrap = (t: string, w: number) => { const lines: string[] = []; let line = ''; for (const x of t.split(/\s+/)) { const y = line ? `${line} ${x}` : x; if (line && m.measureText(y).width > w - 20) { lines.push(line); line = x } else line = y } lines.push(line); return lines.slice(0, 12) }
    const laid = g.rows.map((r) => r.map((t, k) => (t ? wrap(t, cols[k]) : []))), tall = laid.map((r) => Math.max(1, ...r.map((l) => l.length)) * LINE + 14)
    for (let i = 0; i < laid.length && out.length < max;) {
      const c = document.createElement('canvas'), w = Math.round(all1 * scale) + PAD * 2, top = PAD + (g.name ? 44 : 0)
      let to = i, h = 0
      while (to < laid.length && (to === i || (top + (h + tall[to]) * scale + PAD) <= SIDE)) h += tall[to++]
      c.width = Math.max(500, w); c.height = Math.ceil(top + h * scale + PAD)
      const x = c.getContext('2d')!
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#1c1a16'; x.textBaseline = 'top'
      if (g.name) { x.font = `600 24px ${face}`; x.fillText(g.name, PAD, PAD) }
      x.translate(PAD, top); x.scale(scale, scale); x.font = `${FONT}px ${face}`; x.strokeStyle = '#c9c4ba'; x.lineWidth = 1
      let y = 0
      for (; i < to; i++) {
        x.beginPath(); x.moveTo(0, y); x.lineTo(all1, y); x.stroke()
        let at = 0
        laid[i].forEach((l, k) => { l.forEach((t, j) => x.fillText(t, at + 10, y + 9 + j * LINE)); at += cols[k] })
        y += tall[i]
      }
      x.beginPath(); x.moveTo(0, y); x.lineTo(all1, y); let at = 0; for (const wide of [0, ...cols]) { at += wide; x.moveTo(at, 0); x.lineTo(at, y) } x.stroke()
      const b = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.9))
      if (b) out.push(b)
    }
  }
  return out
}
