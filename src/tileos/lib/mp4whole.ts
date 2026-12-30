/* (Dec 29, 18:54, Jacob: "The video that I've made… it's like cut off. It's not clear… I tried to download it, send it on WhatsApp")
 * An iPhone records a video in the app in pieces, a second or two each, with no length on it. The app plays it; Photos and WhatsApp want
 * an ordinary video: one table of contents at its start that says how long it is and where every picture is. This makes that table and
 * puts the pieces after it. Not one picture is changed, and the file isn't read whole (only the little tables between the pieces).
 * Nothing (null) when it's an ordinary video already, or something else (a webm) */
import { boxes, inside, typeAt, type Box } from './mp4sound'

type Sample = { size: number; dts: number; dur: number; cto: number; key: boolean }
type Track = { id: number; trak: Box; scale: number; from?: number; next: number; samples: Sample[]; chunks: { at: number; n: number }[]; usual: { dur: number; size: number; flags: number } }
const u64 = (v: DataView, o: number) => v.getUint32(o) * 2 ** 32 + v.getUint32(o + 4)

/* ---------------- writing boxes ---------------- */
const bytes = (v: DataView, a: number, b: number) => new Uint8Array(v.buffer.slice(v.byteOffset + a, v.byteOffset + b))
function join(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) { out.set(p, o); o += p.length }
  return out
}
function box(type: string, ...parts: Uint8Array[]): Uint8Array {
  const size = 8 + parts.reduce((n, p) => n + p.length, 0), head = new Uint8Array(8)
  new DataView(head.buffer).setUint32(0, size)
  for (let i = 0; i < 4; i++) head[4 + i] = type.charCodeAt(i)
  return join([head, ...parts])
}
const u32s = (list: number[]): Uint8Array => { const out = new Uint8Array(list.length * 4), v = new DataView(out.buffer); list.forEach((x, i) => (x < 0 ? v.setInt32(i * 4, x) : v.setUint32(i * 4, x))); return out }
/** the same number again and again, said once: how many times, and what */
function runs(list: number[]): number[] {
  const out: number[] = []
  list.forEach((x, i) => { if (i && x === list[i - 1]) out[out.length - 2]++; else out.push(1, x) })
  return out
}
const table = (type: string, rows: number[], each: number, version = 0) => box(type, u32s([version * 2 ** 24, rows.length / each, ...rows]))
/** a header's own copy, with how long it is written in it */
function withLength(v: DataView, b: Box, at0: number, at1: number, length: number): Uint8Array {
  const out = bytes(v, b.at, b.end), w = new DataView(out.buffer)
  if (out[0] === 1) { w.setUint32(at1, Math.floor(length / 2 ** 32)); w.setUint32(at1 + 4, length % 2 ** 32) } else w.setUint32(at0, Math.min(length, 0xfffffffe))
  return out
}

/** one ordinary video of one recorded in pieces */
export async function wholeMp4(f: Blob): Promise<Blob | null> {
  /* the file, through a small window: a piece's table and where the next one starts, in one read */
  let win = new DataView(new ArrayBuffer(0)), winAt = 0
  const see = async (at: number, n: number): Promise<DataView | null> => {
    if (at + n > f.size) return null
    if (at < winAt || at + n > winAt + win.byteLength) { win = new DataView(await f.slice(at, Math.min(f.size, at + Math.max(n, 65_536))).arrayBuffer()); winAt = at }
    return new DataView(win.buffer, win.byteOffset + at - winAt, n)
  }
  let moov: DataView | undefined, tracks: Track[] = [], movieScale = 1000
  const data: { from: number; to: number }[] = []
  for (let o = 0; o + 8 <= f.size;) {
    const h = await see(o, Math.min(16, f.size - o))
    if (!h) break
    const type = typeAt(h, 4)
    let size = h.getUint32(0), head = 8
    if (size === 1) { if (h.byteLength < 16) return null; size = u64(h, 8); head = 16 } else if (size === 0) size = f.size - o
    if (size < head) return null
    /* cut off in the middle of a piece: what there is of it isn't used */
    if (o + size > f.size) break
    if (type === 'moov') {
      if (moov || size > 20_000_000) return null
      const m: DataView = new DataView(await f.slice(o + head, o + size).arrayBuffer()), top = boxes(m, 0, m.byteLength), mvex = top.find((b) => b.type === 'mvex'), mvhd = top.find((b) => b.type === 'mvhd')
      if (!mvex || !mvhd) return null
      movieScale = m.getUint32(mvhd.at + (m.getUint8(mvhd.at) === 1 ? 20 : 12)) || 1000
      const usual = boxes(m, mvex.at, mvex.end).filter((b) => b.type === 'trex')
      for (const trak of top.filter((b) => b.type === 'trak')) {
        const tkhd = inside(m, trak, 'tkhd'), mdhd = inside(m, trak, 'mdia', 'mdhd'), stbl = inside(m, trak, 'mdia', 'minf', 'stbl'), stsz = inside(m, stbl, 'stsz')
        if (!tkhd || !mdhd || !stbl) return null
        /* some of it is in the table already: not one of ours */
        if (stsz && m.getUint32(stsz.at + 8) > 0) return null
        const id = m.getUint32(tkhd.at + (m.getUint8(tkhd.at) === 1 ? 20 : 12)), x = usual.find((b) => m.getUint32(b.at + 4) === id)
        tracks.push({ id, trak, scale: m.getUint32(mdhd.at + (m.getUint8(mdhd.at) === 1 ? 20 : 12)) || 1, next: 0, samples: [], chunks: [], usual: { dur: x ? m.getUint32(x.at + 12) : 0, size: x ? m.getUint32(x.at + 16) : 0, flags: x ? m.getUint32(x.at + 20) : 0 } })
      }
      moov = m
    } else if (type === 'moof') {
      const m = await see(o, size)
      if (!moov || !m) return null
      let after = o
      for (const traf of boxes(m, head, size).filter((b) => b.type === 'traf')) {
        const parts = boxes(m, traf.at, traf.end), hd = parts.find((b) => b.type === 'tfhd'), dt = parts.find((b) => b.type === 'tfdt')
        if (!hd) return null
        const has = m.getUint32(hd.at) & 0xffffff, t = tracks.find((x) => x.id === m.getUint32(hd.at + 4))
        if (!t) return null
        const usual = { ...t.usual }
        let k = hd.at + 8, base = has & 0x20000 ? o : after
        if (has & 0x1) { base = u64(m, k); k += 8 }
        if (has & 0x2) k += 4
        if (has & 0x8) { usual.dur = m.getUint32(k); k += 4 }
        if (has & 0x10) { usual.size = m.getUint32(k); k += 4 }
        if (has & 0x20) usual.flags = m.getUint32(k)
        let dts = dt ? (m.getUint8(dt.at) === 1 ? u64(m, dt.at + 4) : m.getUint32(dt.at + 4)) : t.next, at = base
        for (const run of parts.filter((b) => b.type === 'trun')) {
          const w = m.getUint32(run.at) & 0xffffff, signed = m.getUint8(run.at) > 0, n = m.getUint32(run.at + 4)
          let q = run.at + 8, first = -1
          if (w & 0x1) { at = base + m.getInt32(q); q += 4 }
          if (w & 0x4) { first = m.getUint32(q); q += 4 }
          if (n) t.chunks.push({ at, n })
          for (let i = 0; i < n; i++) {
            const s: Sample = { size: usual.size, dts, dur: usual.dur, cto: 0, key: true }
            let flags = i === 0 && first >= 0 ? first : usual.flags
            if (w & 0x100) { s.dur = m.getUint32(q); q += 4 }
            if (w & 0x200) { s.size = m.getUint32(q); q += 4 }
            if (w & 0x400) { flags = m.getUint32(q); q += 4 }
            if (w & 0x800) { s.cto = signed ? m.getInt32(q) : m.getUint32(q); q += 4 }
            s.key = !(flags & 0x10000)
            t.from ??= dts
            t.samples.push(s)
            dts += s.dur; at += s.size
          }
        }
        t.next = dts; after = at
      }
    } else if (type === 'mdat') data.push({ from: o + head, to: o + size })
    o += size
  }
  /* a piece's table came, and the piece itself didn't (the app closed in the middle of it): left off */
  for (const t of tracks) {
    let s = 0
    const keep: Track['chunks'] = [], had: Sample[] = []
    for (const c of t.chunks) { const l = t.samples.slice(s, s + c.n), size = l.reduce((n, x) => n + x.size, 0); s += c.n; if (data.some((d) => c.at >= d.from && c.at + size <= d.to)) { keep.push(c); had.push(...l) } }
    t.chunks = keep; t.samples = had
  }
  tracks = tracks.filter((t) => t.samples.length)
  if (!moov || !tracks.length || !data.length) return null
  const m = moov, start = Math.min(...tracks.map((t) => (t.from || 0) / t.scale))

  /* where each piece goes: one after another, right behind the table */
  const total = data.reduce((n, d) => n + d.to - d.from, 0), big = total > 0xf0000000
  let sum = 0
  const at = data.map((d) => { const x = sum; sum += d.to - d.from; return x })
  const placed = (was: number) => { let a = 0, b = data.length - 1; while (a < b) { const k = (a + b + 1) >> 1; if (data[k].from <= was) a = k; else b = k - 1 } return at[a] + was - data[a].from }
  const lengthOf = (t: Track) => { const l = t.samples[t.samples.length - 1]; return l.dts + l.dur - (t.from || 0) }
  /* each one lasts till the next one starts (a phone that stopped for a moment leaves a gap) */
  const lasts = (t: Track) => t.samples.map((x, i) => Math.max(0, i + 1 < t.samples.length ? t.samples[i + 1].dts - x.dts : x.dur))

  const trakOf = (t: Track, base: number): { bytes: Uint8Array; length: number } => {
    const parts = boxes(m, t.trak.at, t.trak.end), mdia = parts.find((b) => b.type === 'mdia')!, minf = inside(m, mdia, 'minf')!, stbl = inside(m, minf, 'stbl')!
    /* when it starts: the sound a hair after the picture, or what comes before the first word (its own list says) */
    const own = inside(m, t.trak, 'edts', 'elst')
    let late = ((t.from || 0) / t.scale - start) * movieScale, media = 0
    if (own) {
      const v1 = m.getUint8(own.at) === 1, n = m.getUint32(own.at + 4)
      for (let i = 0, o = own.at + 8; i < n; i++, o += v1 ? 20 : 12) { const dur = v1 ? u64(m, o) : m.getUint32(o), mt = v1 ? (m.getInt32(o + 8) < 0 ? -1 : u64(m, o + 8)) : m.getInt32(o + 4); if (mt < 0) late += dur; else { media = mt; break } }
    }
    late = Math.round(late)
    const shown = Math.max(0, Math.round(((lengthOf(t) - media) / t.scale) * movieScale)), rows = [...(late > 0 ? [late, -1, 0x10000] : []), shown, media, 0x10000]
    const edts = late > 0 || media > 0 ? [box('edts', table('elst', rows, 3))] : []
    const cto = t.samples.map((x) => x.cto), keys = t.samples.flatMap((x, i) => (x.key ? [i + 1] : [])), sizes = t.samples.map((x) => x.size)
    const chunkRows: number[] = []
    t.chunks.forEach((c, i) => { if (!i || c.n !== t.chunks[i - 1].n) chunkRows.push(i + 1, c.n, 1) })
    const where = t.chunks.map((c) => base + placed(c.at))
    const tables = box('stbl', ...boxes(m, stbl.at, stbl.end).filter((b) => b.type === 'stsd').map((b) => box('stsd', bytes(m, b.at, b.end))),
      table('stts', runs(lasts(t)), 2), ...(cto.some((x) => x) ? [table('ctts', runs(cto), 2, cto.some((x) => x < 0) ? 1 : 0)] : []), ...(keys.length < t.samples.length ? [table('stss', keys, 1)] : []),
      table('stsc', chunkRows, 3), box('stsz', u32s([0, 0, sizes.length, ...sizes])), big ? box('co64', u32s([0, where.length, ...where.flatMap((x) => [Math.floor(x / 2 ** 32), x % 2 ** 32])])) : table('stco', where, 1))
    const same = (b: Box) => box(b.type, bytes(m, b.at, b.end)), length = late + shown
    const inner = boxes(m, mdia.at, mdia.end).map((b) => (b.type === 'mdhd' ? box('mdhd', withLength(m, b, 16, 24, lengthOf(t))) : b.type === 'minf' ? box('minf', ...boxes(m, minf.at, minf.end).map((x) => (x.type === 'stbl' ? tables : same(x)))) : same(b)))
    return { length, bytes: box('trak', ...parts.flatMap((b) => (b.type === 'edts' ? [] : b.type === 'tkhd' ? [box('tkhd', withLength(m, b, 20, 28, length)), ...edts] : b.type === 'mdia' ? [box('mdia', ...inner)] : [same(b)]))) }
  }
  const contents = (base: number): Uint8Array => {
    const made = new Map(tracks.map((t) => [t.trak.at, trakOf(t, base)])), length = Math.max(...[...made.values()].map((x) => x.length))
    return box('moov', ...boxes(m, 0, m.byteLength).flatMap((b) => (b.type === 'mvex' ? [] : b.type === 'mvhd' ? [box('mvhd', withLength(m, b, 16, 24, length))] : b.type === 'trak' ? (made.has(b.at) ? [made.get(b.at)!.bytes] : []) : [box(b.type, bytes(m, b.at, b.end))])))
  }
  const text = (x: string) => new TextEncoder().encode(x), ftyp = box('ftyp', text('mp42'), u32s([1]), text('isommp41mp42'))
  const label = big ? join([u32s([1]), text('mdat'), u32s([Math.floor((total + 16) / 2 ** 32), (total + 16) % 2 ** 32])]) : join([u32s([total + 8]), text('mdat')])
  const front = ftyp.length + contents(0).length + label.length
  return new Blob([ftyp, contents(front), label, ...data.map((d) => f.slice(d.from, d.to))] as BlobPart[], { type: (f.type || 'video/mp4').split(';')[0] })
}
/** the same file, ordinary: its own name and day. Anything it can't make sense of stays as it was */
export async function wholeVideo(f: File): Promise<File> {
  if (!/mp4|quicktime/i.test(f.type) && !/\.(mp4|m4v|mov)$/i.test(f.name)) return f
  try { const b = await wholeMp4(f); return b ? new File([b], f.name, { type: b.type, lastModified: f.lastModified }) : f } catch (e) { console.warn('a video stayed in pieces', e); return f }
}
