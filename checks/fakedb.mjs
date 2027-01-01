/* a made-up database, for the checks without a screen: rows in a list, asked the way the app asks Supabase */
export function fakeDb() {
  const rows = [], dig = (r, p) => p.split(/->>?/).reduce((v, k) => (v == null ? v : v[k]), r), copy = (x) => JSON.parse(JSON.stringify(x))
  const put = (collection, id, data, o = {}) => { const was = rows.find((r) => r.table === 'tileos_records' && r.collection === collection && r.id === id), r = { table: 'tileos_records', collection, id, data: copy(data), updated_at: o.at || new Date().toISOString() }; if (was) Object.assign(was, r); else rows.push(r); return r }
  const like = (v) => new RegExp('^' + v.replace(/[.+()]/g, '\\$&').replace(/%/g, '.*') + '$')
  const from = (name) => {
    const q = { f: [], n: 1e9, at: 0, op: 'get', cols: '', by: [] }, hit = () => rows.filter((r) => r.table === name && q.f.every((x) => x(r)))
    const shape = (r) => { if (!/:/.test(q.cols)) return r; const o = {}; q.cols.split(',').forEach((c) => { const [a, b] = c.includes(':') ? c.split(/:(.*)/) : [c, c]; const v = dig(r, b.trim()); o[a.trim()] = /->>/.test(b) && v != null && typeof v !== 'string' ? String(v) : v ?? null }); return o }
    const run = () => {
      if (q.op === 'insert' || q.op === 'upsert') { const did = []; for (const r of [].concat(q.v)) { const was = rows.find((x) => x.table === name && (r.tag ? x.tag === r.tag : x.collection === r.collection && x.id === r.id)); if (was) { if (q.op === 'insert') return { data: null, error: { message: 'duplicate key' } }; if (!q.o?.ignoreDuplicates) { Object.assign(was, copy(r), { updated_at: new Date().toISOString() }); did.push(was) } } else { rows.push({ table: name, sent_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...copy(r) }); did.push(r) } } return { data: copy(did), error: null } }
      if (q.op === 'delete') { const l = hit(); l.forEach((r) => rows.splice(rows.indexOf(r), 1)); return { data: l.map((r) => ({ id: r.id })), error: null } }
      if (q.op === 'update') { const l = hit(); l.forEach((r) => Object.assign(r, copy(q.v), { updated_at: new Date().toISOString() })); return { data: l.map((r) => ({ id: r.id })), error: null } }
      let l = hit(); for (const [k, up] of q.by.reverse()) l = [...l].sort((a, b) => (String(dig(a, k)) < String(dig(b, k)) ? -1 : 1) * (up ? 1 : -1))
      return { data: copy(l.slice(q.at, q.at + q.n)).map(shape), count: l.length, error: null }
    }
    const one = async () => { const r = run(); return { data: r.data?.[0] || null, error: r.error } }
    const o = { select: (c = '') => { if (q.op === 'get') q.cols = c; return o }, eq: (p, v) => { q.f.push((r) => dig(r, p) === v); return o }, like: (p, v) => { const re = like(v); q.f.push((r) => re.test(String(dig(r, p) ?? ''))); return o }, in: (p, v) => { q.f.push((r) => v.includes(dig(r, p))); return o }, gte: (p, v) => { q.f.push((r) => String(dig(r, p)) >= v); return o }, lt: (p, v) => { q.f.push((r) => String(dig(r, p)) < v); return o },
      not: (p, _x, v) => { q.f.push((r) => (dig(r, p) ?? null) !== v); return o }, is: (p, v) => { q.f.push((r) => (dig(r, p) ?? null) === v); return o }, order: (k, x) => { q.by.push([k, x?.ascending !== false]); return o }, limit: (n) => { q.n = n; return o }, range: (a, b) => { q.at = a; q.n = b - a + 1; return o },
      insert: (v) => { q.op = 'insert'; q.v = v; return o }, upsert: (v, x) => { q.op = 'upsert'; q.v = v; q.o = x; return o }, update: (v) => { q.op = 'update'; q.v = v; return o }, delete: () => { q.op = 'delete'; return o }, maybeSingle: one, single: one, then: (a, b) => Promise.resolve(run()).then(a, b) }
    return o
  }
  return { rows, put, db: { from, storage: { from: () => ({ createSignedUrls: async (l) => ({ data: l.map((p) => ({ path: p, signedUrl: `https://files.example/object/sign/${p}?token=1` })) }) }) } }, get: (c, id) => rows.find((r) => r.collection === c && r.id === id)?.data, tags: () => rows.filter((r) => r.table === 'tileos_push_sent').map((r) => r.tag) }
}
