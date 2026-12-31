/* (Dec 26, Jacob: "when I send a video, I can't see it in Tile OS… every time someone sends a video, it should be part of the
 * collection") A WhatsApp message's photos, videos, voice notes and papers: fetched from Telnyx and kept in the company's
 * files as soon as they come, whether or not anyone has Tile OS open (every minute, lib/remind's turn; the office's app
 * asks right away when it's open) — and put in the project they're about, when that's sure (lib/wajob).
 *   - Telnyx gives a link to its own copy ("url"); when it couldn't get it, only Meta's id, and the file is read by that
 *     (GET /v2/whatsapp/media/{our number}/{id}). The link's address is Telnyx's to choose, so any https one is taken —
 *     it's read from the message as Telnyx posted it, never from the app — and our key goes only to telnyx.com itself.
 *   - A long video goes straight through to the files, piece by piece, never whole in memory. */
import { extOf, fileRec, filesOf, filesSaid, forProject, fromWords, guessJob, histLine, whoIs, type WaData, type WaFile, type WaMsg } from "./wajob";

type Media = { id?: string; url?: string; type?: string; name?: string };
type Notice = { id: string; jobId?: string; text?: string; when?: string; wa?: any; [k: string]: any };
type Row = { id: string; data: Notice; updated_at: string };
/** what it reads and writes, so it's tested without a database (.work/sp/win53/wamedia.test.ts) */
export type Io = {
  notice(id: string): Promise<Row | null>;
  /** the WhatsApp messages of the last days — all of them, or only those that came with files */
  recent(days: number, files?: boolean): Promise<Row[]>;
  /** a kept file, back again */
  get(path: string): Promise<Uint8Array | null>;
  /** saved only if nobody changed it since it was read */
  save(row: Row, data: Notice): Promise<boolean>;
  put(path: string, body: Uint8Array | ReadableStream, type: string, size: number): Promise<void>;
  records(collections: string[]): Promise<{ collection: string; id: string; data: any }[]>;
  add(collection: string, rows: { id: string; data: any }[]): Promise<void>;
  /** (Dec 26) "Ask which project" is turned on (Settings, WhatsApp); the question, with the projects to tap — kept in their chat */
  asks(): Promise<boolean>;
  /** (Dec 30) what WhatsApp calls one of ours, by Telnyx's id for it */
  name?(sid: string): Promise<string>;
  ask(phone: string, text: string, choices: { id: string; title: string; sub?: string }[]): Promise<boolean>;
  /** a line on top of a project's history */
  note(jobId: string, line: Record<string, unknown>): Promise<void>;
  /** true the first time only */
  once(tag: string): Promise<boolean>;
  fetch: typeof fetch;
  key: string;
};
const BUCKET = "tileos-files";
const WHOLE = 20_000_000;

/** the real ones (the sorting reads and writes the same way: lib/wasort.server) */
export const waIo = () => real();
async function real(): Promise<Io> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as any;
  const T = "tileos_records";
  return {
    async notice(id) { const { data } = await db.from(T).select("id,data,updated_at").eq("collection", "notices").eq("id", id).maybeSingle(); return data || null; },
    async recent(days, files) {
      const since = new Date(Date.now() - days * 864e5).toISOString();
      let q = db.from(T).select("id,data,updated_at").eq("collection", "notices").like("id", "wa.%").gte("updated_at", since);
      if (files) q = q.not("data->wa->media->0", "is", null);
      const { data, error } = await q.order("updated_at", { ascending: false }).limit(400);
      if (error) throw new Error(error.message);
      return data || [];
    },
    async get(path) { const { data } = await db.storage.from(BUCKET).download(path); return data ? new Uint8Array(await data.arrayBuffer()) : null; },
    async save(row, data) {
      const { data: did, error } = await db.from(T).update({ data, client_id: "whatsapp-in", updated_at: new Date().toISOString() }).eq("collection", "notices").eq("id", row.id).eq("updated_at", row.updated_at).select("id");
      return !error && !!did?.length;
    },
    async put(path, body, type, size) {
      if (body instanceof Uint8Array) {
        const { error } = await db.storage.from(BUCKET).upload(path, body, { upsert: true, contentType: type });
        if (error) throw new Error(error.message);
        return;
      }
      /* piece by piece: the storage's own address, with its length when Telnyx said it */
      const base = process.env["SUPABASE_URL"] || "", key = process.env["SUPABASE_SERVICE_ROLE_KEY"] || "";
      const Fixed = (globalThis as any).FixedLengthStream;
      const stream = size && Fixed ? body.pipeThrough(new Fixed(size)) : body;
      const r = await fetch(`${base}/storage/v1/object/${BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`, {
        method: "POST", body: stream as any, duplex: "half",
        headers: { apikey: key, ...(key.startsWith("sb_") ? {} : { Authorization: `Bearer ${key}` }), "content-type": type, "x-upsert": "true" },
      } as RequestInit);
      if (!r.ok) throw new Error(`The files said ${r.status}`);
    },
    async records(cs) { const { records } = await import("./remind.server"); return records(cs); },
    async add(collection, rows) {
      const at = new Date().toISOString();
      const { error } = await db.from(T).upsert(rows.map((r) => ({ collection, id: r.id, data: r.data, client_id: "whatsapp-in", updated_at: at })), { onConflict: "collection,id", ignoreDuplicates: true });
      if (error) throw new Error(error.message);
    },
    async asks() { if (await (await import("./telnyx.server")).goesByHand()) return false; const { data } = await db.from(T).select("data").eq("collection", "rules").eq("id", "k:wa").maybeSingle(); return data?.data?.which === true; },
    async name(sid) { const { waName } = await import("./telnyx.server"); return waName(sid).catch(() => ""); },
    async ask(phone, text, choices) {
      const { askWhatsApp } = await import("./telnyx.server");
      const r = await askWhatsApp(phone, text, choices);
      if (!r.ok) { console.error("whatsapp: which project not asked", r.why); return false; }
      const { keepOurs } = await import("./whatsapp.server");
      await keepOurs({ id: `wa.out.${Date.now()}`, phone, body: `${text}\n${choices.map((c) => c.title).join(" / ")}`, sent: r, more: { ask: true } });
      return true;
    },
    async note(jobId, line) {
      /* on the history as it is now: written only if nobody wrote on it meanwhile */
      for (let n = 0; n < 3; n++) {
        const { data: row } = await db.from(T).select("data,updated_at").eq("collection", "hist").eq("id", jobId).maybeSingle();
        const at = new Date().toISOString();
        const now = [line, ...(Array.isArray(row?.data) ? row.data : [])];
        const { data: did, error } = row
          ? await db.from(T).update({ data: now, client_id: "whatsapp-in", updated_at: at }).eq("collection", "hist").eq("id", jobId).eq("updated_at", row.updated_at).select("id")
          : await db.from(T).insert({ collection: "hist", id: jobId, data: now, client_id: "whatsapp-in", updated_at: at }).select("id");
        if (!error && did?.length) return;
      }
    },
    async once(tag) { const { error } = await db.from("tileos_push_sent").insert({ tag }); return !error; },
    fetch: (...a: Parameters<typeof fetch>) => fetch(...a),
    key: process.env["TELNYX_API_KEY"] || "",
  };
}

const isTelnyx = (u: string) => /^https:\/\/(?:[\w-]+\.)*telnyx\.com\//i.test(u);
/** a link we'd open: https, a real name (never an address inside a network) */
const goodLink = (u?: string): u is string => { try { const x = new URL(u || ""); return x.protocol === "https:" && /\.[a-z]{2,}$/i.test(x.hostname) && !/^(localhost|.*\.(local|internal))$/i.test(x.hostname); } catch { return false; } };

/** one file, open to read: from Telnyx's link, else by its id with our number — or what they said */
async function pull(io: Io, m: Media, ours: string): Promise<Response | string> {
  const auth = { Authorization: `Bearer ${io.key}` };
  let said = "";
  if (goodLink(m.url)) {
    const r = await io.fetch(m.url, isTelnyx(m.url) ? { headers: auth } : {}).catch(() => null);
    if (r?.ok) return r;
    said = r ? String(r.status) : "no answer";
  }
  if (m.id && ours) {
    const n = ours.replace(/\D/g, "");
    const r = await io.fetch(`https://api.telnyx.com/v2/whatsapp/media/${encodeURIComponent(n.length === 10 ? `+1${n}` : `+${n}`)}/${encodeURIComponent(m.id)}`, { headers: auth }).catch(() => null);
    if (r?.ok) return r;
    said = [said, r ? String(r.status) : "no answer"].filter(Boolean).join(", ");
  }
  return said || "no link";
}

export type Kept = { ok: true; file: WaFile; audio?: string } | { ok: false; why: string };
/** keep one of a message's files (once: asked again, it's the same place). A voice note comes back too, to be written down */
export async function keepOne(id: string, i: number, given?: Io, row0?: Row): Promise<Kept> {
  const io = given || (await real());
  if (!io.key) return { ok: false, why: "The Telnyx key isn’t in Lovable yet" };
  const row = row0 || (await io.notice(id));
  const m: Media | undefined = row?.data?.wa?.media?.[i];
  if (!row || !m) return { ok: false, why: "That message isn’t here" };
  /* kept already: the same one (a voice note comes back from the company's own files, to be written down) */
  const had = filesOf(row.data.wa).find((f) => f.i === i);
  if (had) {
    const bytes = /^audio\//.test(had.type) ? await io.get(had.path).catch(() => null) : null;
    return { ok: true, file: had, ...(bytes && bytes.length < 8_000_000 ? { audio: Buffer.from(bytes).toString("base64") } : {}) };
  }
  /* our own number: on a message someone sent in it's who it's to; on one answered from the phone, too (both kept that way) */
  const r = await pull(io, m, String(row.data.wa.to || ""));
  if (typeof r === "string") { console.error("whatsapp file not there", id, i, r); return { ok: false, why: /^(404|410)$|, (404|410)$/.test(r) ? "WhatsApp doesn’t have it anymore" : `Telnyx didn’t give it (${r})` }; }
  const said = (r.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  /* (kept before as "video/*": what it is, when nobody says better) */
  const type = said && !/octet-stream$/.test(said) ? said : ({ "video/*": "video/mp4", "image/*": "image/jpeg", "audio/*": "audio/ogg", "sticker/*": "image/webp", "document/*": "application/octet-stream" } as Record<string, string>)[m.type || ""] || String(m.type || "").split(";")[0] || "application/octet-stream";
  const path = `wa/${id}/${i}.${extOf(type, m.name)}`;
  const len = Number(r.headers.get("content-length")) || 0;
  let size = len, audio: string | undefined;
  try {
    if (r.body && (len > WHOLE || (!len && /^video\//.test(type)))) await io.put(path, r.body, type, len);
    else {
      const bytes = new Uint8Array(await r.arrayBuffer());
      if (!bytes.length) return { ok: false, why: "It came empty" };
      size = bytes.length;
      await io.put(path, bytes, type, size);
      if (type.startsWith("audio/") && size < 8_000_000) audio = Buffer.from(bytes).toString("base64");
    }
  } catch (e) {
    console.error("whatsapp file not kept", id, i, e);
    return { ok: false, why: "Couldn’t keep it" };
  }
  return { ok: true, file: { i, path, type, ...(size ? { size } : {}), ...(m.name ? { name: m.name } : {}) }, audio };
}

/** when to try again: right away, then further and further apart, for two days */
const WAIT = [0, 1, 2, 5, 15, 60, 240, 720, 1440, 2880];
const day = (iso: string) => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" }).format(new Date(iso));

/** every minute: the files that came in and aren't kept yet, and each message's files in its project once that's sure */
export async function waFilesNow(given?: Io, now = Date.now()): Promise<{ kept: number; filed: number; missing: number; asked: number }> {
  const io = given || (await real());
  const out = { kept: 0, filed: 0, missing: 0, asked: 0 };
  if (!io.key) return out;
  const start = Date.now();
  const rows = (await io.recent(14, true)).filter((r) => r.data?.wa?.media?.length);
  /* 1. kept (the minute's turn has 30 seconds in all: what's left waits for the next one) */
  let budget = 12;
  for (const row of rows) {
    const wa = row.data.wa;
    const have = new Set(filesOf(wa).map((f) => f.i));
    const want = (wa.media as Media[]).map((_, i) => i).filter((i) => !have.has(i));
    if (!want.length) continue;
    const tries = Number(wa.tries) || 0;
    if (tries >= WAIT.length || now - Date.parse(wa.at || row.updated_at) < WAIT[tries] * 60_000) { out.missing++; continue; }
    if (budget <= 0 || Date.now() - start > 15_000) continue;
    const got: WaFile[] = [];
    for (const i of want) { if (budget-- <= 0) break; const k = await keepOne(row.id, i, io, row).catch(() => null); if (k?.ok) got.push(k.file); }
    /* on the message as it is now (the office's app may have written on it meanwhile) */
    for (let n = 0; n < 3; n++) {
      const cur = n ? await io.notice(row.id) : row;
      if (!cur?.data?.wa) break;
      const files = [...filesOf(cur.data.wa).filter((f) => !got.some((g) => g.i === f.i)), ...got].sort((a, b) => a.i - b.i);
      const data = { ...cur.data, wa: { ...cur.data.wa, ...(files.length ? { files, kept: files.map((f) => f.path) } : {}), tries: tries + 1 } };
      if (await io.save(cur, data)) { row.data = data; break; }
    }
    out.kept += got.length;
    if (got.length < want.length) out.missing++;
  }
  /* 2. in their project: each message's once. One it couldn't tell is looked at again while the talk about it may still
     come (half an hour), then once an hour (someone added as a contact, a project named since) — not every minute */
  const hourly = new Date(now).getUTCMinutes() === 7;
  const open = rows.filter((r) => {
    const wa = r.data.wa, age = now - Date.parse(wa.at || r.updated_at);
    if (wa.filed || !filesOf(wa).some((f) => forProject(f, wa.type))) return false;
    return !!r.data.jobId || age < 30 * 60_000 || (hourly && age < 7 * 864e5);
  });
  if (!open.length) return out;
  const recs = await io.records(["jobs", "clients", "team", "crewDays"]);
  const pick = (c: string) => recs.filter((r) => r.collection === c);
  const D: WaData = { jobs: Object.fromEntries(pick("jobs").map((r) => [r.id, { ...r.data, id: r.id }])), clients: Object.fromEntries(pick("clients").map((r) => [r.id, r.data])), team: pick("team").map((r) => ({ ...r.data, key: r.data?.key || r.id })), crewDays: Object.fromEntries(pick("crewDays").map((r) => [r.id, r.data])) };
  const all = (await io.recent(14)).map((r) => ({ id: r.id, jobId: r.data?.jobId, wa: { ...(r.data?.wa || {}), how: r.data?.wa?.how } })) as WaMsg[];
  const last = (p?: string) => String(p || "").replace(/\D/g, "").slice(-10);
  /* one line in the project's history for the ones that came together */
  const lines = new Map<string, { job: string; who: string; at: string; from: string; files: WaFile[] }>();
  const lost = new Map<string, { row: Row; among: string[] }[]>();
  for (const row of open) {
    const wa = row.data.wa;
    const g = guessJob(D, { id: row.id, jobId: row.data.jobId, wa }, all.filter((m) => last(m.wa.from) === last(wa.from)));
    if (!g.job && !wa.echo) { const k = last(wa.from); lost.set(k, [...(lost.get(k) || []), { row, among: g.among }]); }
    if (!g.job || !(await io.once(`wafile:${row.id}`))) continue;
    const who = whoIs(D, wa.from);
    const at = day(wa.at || row.updated_at);
    const mine = filesOf(wa).filter((f) => forProject(f, wa.type)), from = fromWords(wa, who.name), by = (wa.echo ? wa.by : who.key) || "";
    const files = mine.map((f) => fileRec({ id: row.id, at }, f, { jobId: g.job!, by, from }));
    const k = `${g.job}|${from}`;
    lines.set(k, { job: g.job, who: by || "system", at, from, files: [...(lines.get(k)?.files || []), ...mine] });
    await io.add("files", files.map((r) => ({ id: r.id, data: r })));
    for (let n = 0; n < 3; n++) {
      const cur = await io.notice(row.id);
      if (!cur?.data?.wa) break;
      if (await io.save(cur, { ...cur.data, jobId: cur.data.jobId || g.job, wa: { ...cur.data.wa, filed: g.job, how: cur.data.wa.how || g.how } })) break;
    }
    out.filed += files.length;
  }
  /* 3. (Dec 26) nobody can tell: whoever sent them is asked, once for the ones sent together, with the projects to tap. Only
     when it's turned on; a minute and a half after their last word (it may still come), and never about an old one */
  const ready = [...lost.entries()].filter(([, l]) => l.some((x) => !x.row.data.wa.asked));
  if (ready.length && (await io.asks())) for (const [phone, l] of ready) {
    const said = all.filter((m) => last(m.wa.from) === phone).map((m) => Date.parse(m.wa.at || "") || 0), quiet = now - Math.max(...said);
    const group = l.filter((x) => !x.row.data.wa.asked && now - Date.parse(x.row.data.wa.at || "") < 60 * 60_000);
    if (!group.length || quiet < 90_000 || quiet > 45 * 60_000) continue;
    group.sort((a, b) => Date.parse(a.row.data.wa.at) - Date.parse(b.row.data.wa.at));
    const about = group[group.length - 1], among = about.among.filter((id) => D.jobs[id]).slice(0, 10);
    if (among.length < 2 || !(await io.once(`waask:${about.row.id}`))) continue;
    const files = group.flatMap((x) => filesOf(x.row.data.wa).filter((f) => forProject(f, x.row.data.wa.type)));
    const text = files.length === 1 ? `Which project is this ${filesSaid(files)} for?` : `Which project are these ${filesSaid(files)} for?`;
    if (!(await io.ask(phone, text, among.map((id) => ({ id: `wf:${about.row.id}:${id}`, title: D.jobs[id].name, sub: D.jobs[id].address }))))) continue;
    out.asked++;
    for (const x of group) for (let n = 0; n < 3; n++) {
      const cur = await io.notice(x.row.id);
      if (!cur?.data?.wa || (await io.save(cur, { ...cur.data, wa: { ...cur.data.wa, asked: about.row.id } }))) break;
    }
  }
  for (const l of lines.values()) await io.note(l.job, { date: l.at, who: l.who, kind: "field", title: histLine(l.files, l.from) }).catch(() => undefined);
  return out;
}
