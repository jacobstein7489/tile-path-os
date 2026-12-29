/* (Dec 13, Jacob: "How come I can't upload videos") A file going up to the company's storage. A phone video is big: it
 * goes in parts (6 MB each — the resumable way the storage takes a big file), so the line at the foot of the screen can
 * say how far it is, and a signal that drops for a moment picks up where it got to. Too big for the bucket (it was made
 * taking 50 MB a file): its limit comes off once, from the server, and it goes again. Small files: the plain way, as
 * before. Nothing here knows the app — the storage's address, the sign-in and the plain way come in */

export type UpErr = { status?: number; message?: string }
/** the storage's address and key, the signed-in person's token (asked each time: it's renewed while a big one goes) */
export type Net = { url: string; key?: string; token: () => Promise<string | undefined>; fetch?: typeof fetch; wait?: (ms: number) => Promise<void> }

export const PART = 6 * 1024 * 1024
export const tooBig = (e: UpErr) => e.status === 413 || /exceeded the maximum allowed size|maximum size exceeded|too large/i.test(e.message || '')
export const mbOf = (n: number) => (n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 1024 ** 2))} MB`)
const httpErr = (status: number, message: string) => Object.assign(new Error(message), { status })
const b64 = (v: string) => btoa(String.fromCharCode(...new TextEncoder().encode(v)))

/** (Dec 29, 13:07, Jacob: "I can't wait… I exited and it didn't save") where a file's upload was going, kept: the app closed in the
 *  middle of it, it goes on from there the next time, not from the start */
export type KeepUp = { at?: string; set: (at: string) => void }
/** the resumable way: made, then sent part by part (where it got to is asked again when the signal drops) */
export async function upInParts(net: Net, bucket: string, path: string, file: Blob, onPct?: (pct: number) => void, keep?: KeepUp): Promise<void> {
  const f = net.fetch || fetch
  const wait = net.wait || ((ms: number) => new Promise<void>((res) => setTimeout(res, ms)))
  const base = net.url.replace(/\/+$/, '')
  if (!base || !(await net.token())) throw httpErr(0, 'not signed in')
  const head = async (): Promise<Record<string, string>> => ({ 'Tus-Resumable': '1.0.0', authorization: `Bearer ${await net.token()}`, ...(net.key ? { apikey: net.key } : {}), 'x-upsert': 'false' })
  const got = async (at: string) => { const h = await f(at, { method: 'HEAD', headers: await head() }), o = Number(h.headers.get('Upload-Offset')); return h.ok && Number.isFinite(o) ? o : -1 }
  let at = keep?.at || '', off = at ? await got(at).catch(() => -1) : -1
  const meta = [['bucketName', bucket], ['objectName', path], ['contentType', file.type || 'application/octet-stream'], ['cacheControl', '3600']].map(([k, v]) => `${k} ${b64(v)}`).join(',')
  if (off < 0) {
    const made = await f(`${base}/storage/v1/upload/resumable`, { method: 'POST', headers: { ...(await head()), 'Upload-Length': String(file.size), 'Upload-Metadata': meta } })
    /* all of it was there already: only the app didn't hear so */
    if (made.status === 409 && keep) { onPct?.(100); return }
    if (made.status !== 201) throw httpErr(made.status, (await made.text().catch(() => '')) || `HTTP ${made.status}`)
    const loc = made.headers.get('Location')
    if (!loc) throw httpErr(0, 'no address to send it to')
    at = new URL(loc, base + '/').toString(); off = 0
    keep?.set(at)
  }
  let tries = 0
  onPct?.(Math.min(100, Math.round((off / file.size) * 100)))
  while (off < file.size) {
    try {
      const r = await f(at, { method: 'PATCH', headers: { ...(await head()), 'Upload-Offset': String(off), 'Content-Type': 'application/offset+octet-stream' }, body: file.slice(off, Math.min(file.size, off + PART)) })
      if (r.status === 204 || r.ok) {
        const o = Number(r.headers.get('Upload-Offset'))
        off = Number.isFinite(o) && o > off ? o : Math.min(file.size, off + PART)
        tries = 0
        onPct?.(Math.min(100, Math.round((off / file.size) * 100)))
        continue
      }
      /* 409: the storage has it somewhere else than we thought — asked below; 5xx: try that part again */
      if (r.status !== 409 && r.status < 500) throw httpErr(r.status, (await r.text().catch(() => '')) || `HTTP ${r.status}`)
      throw new Error(`HTTP ${r.status}`)
    } catch (e: any) {
      if (e?.status) throw e
      /* the signal dropped (or the part didn't land): where it got to, and on from there — a few times, longer each */
      if (++tries > 6) throw httpErr(0, e?.message || 'The signal dropped')
      await wait(800 * tries * tries)
      try { const o = await got(at); if (o >= 0) off = o } catch { /* still no signal */ }
    }
  }
}

type Up = { net: Net; bucket: string; path: string; file: Blob; onPct?: (pct: number) => void; keep?: KeepUp; /** the plain way (one request) */ plain: () => Promise<UpErr | null> }
/** once: a big file in parts (else — or when that way doesn't work here — the plain way). What went wrong, or nothing */
export async function upOnce(o: Up): Promise<UpErr | null> {
  let tried = false
  if (o.file.size > PART) {
    try { await upInParts(o.net, o.bucket, o.path, o.file, o.onPct, o.keep); return null } catch (e: any) {
      if (e?.status === 413) return { status: 413, message: e.message }
      tried = true
    }
  }
  const err = await o.plain()
  if (!err) { o.onPct?.(100); return null }
  /* the parts all landed but the answer didn't: it's there */
  if ((tried || o.keep) && (err.status === 409 || /already exists|duplicate/i.test(err.message || ''))) return null
  return err
}

/** up — once more without the bucket's own limit when it was too big for it. Throws what went wrong, in words */
export async function upFile(o: Up & { capOff: () => Promise<boolean> }): Promise<void> {
  let err = await upOnce(o)
  if (err && tooBig(err) && (await o.capOff())) err = await upOnce(o)
  if (!err) return
  throw new Error(tooBig(err) ? `it’s ${mbOf(o.file.size)}, more than the app takes` : /bucket|not.?found|does not exist/i.test(err.message || '') ? 'files need a one-time setup. In Lovable, type “Apply pending Supabase migrations”.' : err.message || 'Couldn’t keep the file')
}
