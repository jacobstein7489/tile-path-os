/* (Dec 29, 13:07, Jacob: "It needs to be 100% perfect") Undo takes back its own change, and only that one. It used to put everything
 * back the way it was before it: a video that went up since, an update that filled itself in, a message that came in, all gone with
 * it. a: before the change. b: right after it. c: now. What the change didn't touch stays the way it is now. (Every change shares
 * what it didn't touch with the one before, so "the same" is the very same object) */
const plain = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const idOf = (x: unknown) => (plain(x) && (typeof x.id === 'string' || typeof x.id === 'number') ? x.id : x)

export function undone(a: any, b: any, c: any): any {
  if (a === b) return c
  if (c === b) return a
  if (Array.isArray(a) && Array.isArray(b) && Array.isArray(c)) {
    const was = new Map(a.map((x) => [idOf(x), x])), did = new Map(b.map((x) => [idOf(x), x]))
    /* what it added goes, what it changed is put back, what it took away comes back where it was */
    const out = c.filter((x) => was.has(idOf(x)) || !did.has(idOf(x))).map((x) => { const k = idOf(x); return was.has(k) && did.has(k) ? undone(was.get(k), did.get(k), x) : x })
    a.forEach((x, i) => { const k = idOf(x); if (!did.has(k) && !out.some((y) => idOf(y) === k)) out.splice(Math.min(i, out.length), 0, x) })
    return out
  }
  if (plain(a) && plain(b) && plain(c)) {
    const out: Record<string, unknown> = { ...c }
    new Set([...Object.keys(a), ...Object.keys(b)]).forEach((k) => {
      if (a[k] === b[k]) return
      if (!(k in a)) delete out[k]
      else out[k] = k in b && k in c ? undone(a[k], b[k], c[k]) : a[k]
    })
    return out
  }
  return a
}
