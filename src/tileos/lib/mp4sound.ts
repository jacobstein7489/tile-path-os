/* (Dec 27) The sound of a phone's video (mp4, mov), taken out on its own. A minute of video can be 200 MB, its sound is
 * half a MB: only the video's table of contents and the sound's own pieces are read, never the whole thing. It comes back
 * as plain AAC, which every phone and browser opens (a whole video, an iPhone often doesn't). Two ways a phone makes one:
 * whole (its own camera, WhatsApp), or in pieces as it records (the app's camera on an iPhone). Nothing when it's neither
 * (a webm): then the video itself is tried */

export type Box = { type: string; at: number; end: number }
export const typeAt = (v: DataView, o: number) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3))

/** the boxes between two places: each one's name, and where what's in it starts and ends */
export function boxes(v: DataView, from: number, to: number): Box[] {
  const out: Box[] = []
  let o = from
  while (o + 8 <= to) {
    let size = v.getUint32(o)
    let head = 8
    if (size === 1) { if (o + 16 > to) break; size = v.getUint32(o + 8) * 2 ** 32 + v.getUint32(o + 12); head = 16 } else if (size === 0) size = to - o
    if (size < head || o + size > to) break
    out.push({ type: typeAt(v, o + 4), at: o + head, end: o + size })
    o += size
  }
  return out
}
export const inside = (v: DataView, b: Box | undefined, ...path: string[]): Box | undefined => path.reduce<Box | undefined>((x, t) => (x ? boxes(v, x.at, x.end).find((y) => y.type === t) : undefined), b)

/** the video's table of contents ("moov"): at its start, or its end */
async function contents(f: Blob): Promise<DataView | null> {
  let o = 0
  for (let n = 0; n < 200 && o + 8 <= f.size; n++) {
    const h = new DataView(await f.slice(o, o + 16).arrayBuffer())
    if (h.byteLength < 8) return null
    let size = h.getUint32(0)
    const type = typeAt(h, 4)
    let head = 8
    if (size === 1 && h.byteLength >= 16) { size = h.getUint32(8) * 2 ** 32 + h.getUint32(12); head = 16 } else if (size === 0) size = f.size - o
    if (size < head) return null
    if (type === 'moov') return size > 80_000_000 ? null : new DataView(await f.slice(o + head, o + size).arrayBuffer())
    o += size
  }
  return null
}

/** what an AAC frame says about itself: its kind, how fast, how many channels */
function aacOf(v: DataView, b: Box): { profile: number; rate: number; ch: number } | null {
  /* the descriptors, one in the other: the last (5) is the sound's own settings */
  let o = b.at + 4
  const len = () => { let n = 0; for (let i = 0; i < 4 && o < b.end; i++) { const c = v.getUint8(o++); n = (n << 7) | (c & 0x7f); if (!(c & 0x80)) break } return n }
  while (o < b.end) {
    const tag = v.getUint8(o++)
    const n = len()
    if (tag === 3) { const flags = v.getUint8(o + 2); o += 3; if (flags & 0x80) o += 2; if (flags & 0x40) o += 1 + v.getUint8(o); if (flags & 0x20) o += 2; continue }
    if (tag === 4) { o += 13; continue }
    if (tag === 5) {
      let bit = 0
      const bits = (k: number) => { let x = 0; for (; k > 0; k--, bit++) x = (x << 1) | ((v.getUint8(o + (bit >> 3)) >> (7 - (bit & 7))) & 1); return x }
      if (n < 2 || o + n > b.end) return null
      let aot = bits(5)
      const rate = bits(4)
      if (rate === 15) return null
      const ch = bits(4)
      if (aot === 5 || aot === 29) { if (bits(4) === 15) bits(24); aot = bits(5) }
      return aot >= 1 && aot <= 4 && ch >= 1 && ch <= 7 ? { profile: aot - 1, rate, ch } : null
    }
    o += n
  }
  return null
}

/** the sound's pieces, in order: where each run of them starts, and every size in it */
type Run = { at: number; sizes: number[] }
/** a whole video: its tables say it all */
function wholeRuns(v: DataView, stbl: Box): Run[] {
  const [stsz, stsc, stco, co64] = ['stsz', 'stsc', 'stco', 'co64'].map((t) => inside(v, stbl, t))
  if (!stsz || !stsc || !(stco || co64)) return []
  const same = v.getUint32(stsz.at + 4)
  const count = v.getUint32(stsz.at + 8)
  const chunks = v.getUint32((stco || co64)!.at + 4)
  const chunkAt = (i: number) => (stco ? v.getUint32(stco.at + 8 + i * 4) : v.getUint32(co64!.at + 8 + i * 8) * 2 ** 32 + v.getUint32(co64!.at + 12 + i * 8))
  const runs = v.getUint32(stsc.at + 4)
  const list: Run[] = []
  for (let c = 0, r = 0, s = 0; c < chunks && s < count; c++) {
    while (r + 1 < runs && v.getUint32(stsc.at + 8 + (r + 1) * 12) <= c + 1) r++
    const sizes: number[] = []
    for (let n = v.getUint32(stsc.at + 12 + r * 12); n > 0 && s < count; n--, s++) sizes.push(same || v.getUint32(stsz.at + 12 + s * 4))
    list.push({ at: chunkAt(c), sizes })
  }
  return list
}
/** one recorded in pieces: each piece has a little table of its own ("moof") */
async function piecedRuns(f: Blob, v: DataView, track: number): Promise<Run[]> {
  const trex = boxes(v, 0, v.byteLength).filter((b) => b.type === 'mvex').flatMap((b) => boxes(v, b.at, b.end)).find((b) => b.type === 'trex' && v.getUint32(b.at + 4) === track)
  const usual = trex ? v.getUint32(trex.at + 16) : 0
  const list: Run[] = []
  for (let o = 0; o + 8 <= f.size;) {
    const h = new DataView(await f.slice(o, o + 16).arrayBuffer())
    let size = h.getUint32(0)
    if (size === 1 && h.byteLength >= 16) size = h.getUint32(8) * 2 ** 32 + h.getUint32(12); else if (size === 0) size = f.size - o
    if (size < 8) break
    if (typeAt(h, 4) === 'moof' && size < 20_000_000) {
      const m = new DataView(await f.slice(o, o + size).arrayBuffer())
      let after = o
      for (const traf of boxes(m, 8, m.byteLength).filter((b) => b.type === 'traf')) {
        const parts = boxes(m, traf.at, traf.end)
        const hd = parts.find((b) => b.type === 'tfhd')
        if (!hd) continue
        const has = m.getUint32(hd.at) & 0xffffff
        let k = hd.at + 8
        let base = has & 0x20000 ? o : after
        if (has & 1) { base = m.getUint32(k) * 2 ** 32 + m.getUint32(k + 4); k += 8 }
        if (has & 2) k += 4
        if (has & 8) k += 4
        const each = has & 0x10 ? m.getUint32(k) : usual
        let at = base
        for (const run of parts.filter((b) => b.type === 'trun')) {
          const w = m.getUint32(run.at) & 0xffffff
          const n = m.getUint32(run.at + 4)
          let q = run.at + 8
          if (w & 1) { at = base + m.getInt32(q); q += 4 }
          if (w & 4) q += 4
          const sizes: number[] = []
          for (let i = 0; i < n; i++) { if (w & 0x100) q += 4; if (w & 0x200) { sizes.push(m.getUint32(q)); q += 4 } else sizes.push(each); if (w & 0x400) q += 4; if (w & 0x800) q += 4 }
          if (m.getUint32(hd.at + 4) === track && n) list.push({ at, sizes })
          at += sizes.reduce((a, x) => a + x, 0)
        }
        after = at
      }
    }
    o += size
  }
  return list
}

/** read many pieces of a file with few reads: ones close together are read as one */
async function piecesOf(f: Blob, list: { at: number; size: number }[], use: (i: number, bytes: Uint8Array) => void) {
  const order = list.map((_, i) => i).sort((a, b) => list[a].at - list[b].at)
  for (let i = 0; i < order.length;) {
    const at = list[order[i]].at
    let end = at + list[order[i]].size
    let j = i + 1
    for (; j < order.length; j++) {
      const p = list[order[j]]
      if (p.at - end > 200_000 || p.at + p.size - at > 6_000_000) break
      end = Math.max(end, p.at + p.size)
    }
    const buf = new Uint8Array(await f.slice(at, end).arrayBuffer())
    for (; i < j; i++) { const p = list[order[i]]; use(order[i], buf.subarray(p.at - at, p.at - at + p.size)) }
  }
}

/** the sound of a video, on its own */
export async function mp4Sound(f: Blob): Promise<Blob | null> {
  const v = await contents(f)
  if (!v) return null
  for (const trak of boxes(v, 0, v.byteLength).filter((b) => b.type === 'trak')) {
    const hdlr = inside(v, trak, 'mdia', 'hdlr')
    if (!hdlr || typeAt(v, hdlr.at + 8) !== 'soun') continue
    const stbl = inside(v, trak, 'mdia', 'minf', 'stbl')
    const stsd = inside(v, stbl, 'stsd')
    const tkhd = inside(v, trak, 'tkhd')
    if (!stbl || !stsd || !tkhd) continue
    /* its first (only) kind of sound: AAC. (an iPhone can keep a second track of its own kind: passed over) */
    const kind = boxes(v, stsd.at + 8, stsd.end)[0]
    if (!kind || kind.type !== 'mp4a') continue
    /* where its own boxes start: a QuickTime one keeps more numbers first, and the settings a box deeper */
    const more = [0, 16, 36][v.getUint16(kind.at + 8)] ?? 0
    const own = { ...kind, at: kind.at + 28 + more }
    const esds = inside(v, own, 'esds') || inside(v, own, 'wave', 'esds')
    const aac = esds && aacOf(v, esds)
    if (!aac) continue
    const whole = wholeRuns(v, stbl)
    const runs = whole.length ? whole : await piecedRuns(f, v, v.getUint32(tkhd.at + (v.getUint8(tkhd.at) === 1 ? 20 : 12)))
    const list = runs.map((r) => ({ at: r.at, sizes: r.sizes, size: r.sizes.reduce((a, x) => a + x, 0) }))
    if (!list.length) continue
    /* each piece with its own little label in front (what plain AAC is) */
    const out: Uint8Array[] = new Array(list.length)
    await piecesOf(f, list, (i, bytes) => {
      const c = list[i]
      const to = new Uint8Array(c.size + c.sizes.length * 7)
      let from = 0, o = 0
      for (const size of c.sizes) {
        const n = size + 7
        to.set([0xff, 0xf1, (aac.profile << 6) | (aac.rate << 2) | (aac.ch >> 2), ((aac.ch & 3) << 6) | (n >> 11), (n >> 3) & 0xff, ((n & 7) << 5) | 0x1f, 0xfc], o)
        to.set(bytes.subarray(from, from + size), o + 7)
        from += size; o += n
      }
      out[i] = to
    })
    return new Blob(out as BlobPart[], { type: 'audio/aac' })
  }
  return null
}
