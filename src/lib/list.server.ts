/* (Dec 8) An installer's touch-ups, with their photos and videos, on a page of its own — the link that goes with his
 * list on WhatsApp. No sign-in: the link itself is the key (his name and a code only the server can make). It shows
 * what's still his to fix right now, on each job: what, where, and its photos and videos (good for a week from when the
 * page is opened). Nothing else of the company's is on it. */
import { createHmac, timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const db = () => supabaseAdmin as any;
const BUCKET = "tileos-files";
const WEEK = 60 * 60 * 24 * 7;

/* ---------------- the link's code ---------------- */
const secret = () => process.env["LIST_LINK_SECRET"] || process.env["SUPABASE_SERVICE_ROLE_KEY"] || "";
const sign = (who: string, key = secret()) => createHmac("sha256", key).update("tileos-list:" + who).digest("base64url").slice(0, 24);
/** his link's code: "jose.Ab3…" — the same every time (his list as it is when it's opened) */
export function listToken(who: string, key = secret()): string | null {
  if (!key || !/^[\w-]{1,40}$/.test(who)) return null;
  return `${who}.${sign(who, key)}`;
}
/** whose list a code is — or nobody's (made up, or changed) */
export function whoOfToken(token: string, key = secret()): string | null {
  const m = /^([\w-]{1,40})\.([\w-]{24})$/.exec(token || "");
  if (!m || !key) return null;
  const a = Buffer.from(sign(m[1], key));
  const b = Buffer.from(m[2]);
  return a.length === b.length && timingSafeEqual(a, b) ? m[1] : null;
}

/* ---------------- the page ---------------- */
export type ListMedia = { kind: "photo" | "video"; url: string };
export type ListItem = { text: string; where?: string; media: ListMedia[] };
export type ListJob = { name: string; address?: string; items: ListItem[] };
const esc = (x: unknown) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const mapsTo = (a: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a)}`;
const dayWords = () => { try { return new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" }).format(new Date()); } catch { return ""; } };

/** the page, in words and pictures — the same look as Tile OS: plain, calm, one column on a phone */
export function renderList(o: { name: string; jobs: ListJob[]; day?: string }): string {
  const n = o.jobs.reduce((k, j) => k + j.items.length, 0);
  const media = o.jobs.flatMap((j) => j.items.flatMap((i) => i.media));
  const firstPhoto = media.find((m) => m.kind === "photo")?.url;
  const sub = n ? `${n} to fix on ${o.jobs.length} ${o.jobs.length === 1 ? "job" : "jobs"}${o.day ? ` · ${o.day}` : ""}` : "Nothing to fix right now. Thank you!";
  let k = 0;
  const jobs = o.jobs.map((j) => `
    <section class="job">
      <h2>${esc(j.name)}</h2>
      ${j.address ? `<a class="addr" href="${esc(mapsTo(j.address))}">${esc(j.address)}</a>` : ""}
      <ol>${j.items.map((i) => `
        <li value="${++k}">
          <div class="what">${esc(i.text)}</div>
          ${i.where ? `<div class="where">${esc(i.where)}</div>` : ""}
          ${i.media.length ? `<div class="media">${i.media.map((m) => m.kind === "video"
            ? `<video controls playsinline preload="metadata" src="${esc(m.url)}"></video>`
            : `<a href="${esc(m.url)}"><img src="${esc(m.url)}" alt="" loading="lazy"></a>`).join("")}</div>` : ""}
        </li>`).join("")}
      </ol>
    </section>`).join("");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex">
<title>Touch-ups for ${esc(o.name)} · Cobblestone</title>
<meta property="og:title" content="Touch-ups for ${esc(o.name)}">
<meta property="og:description" content="${esc(sub)}${media.length ? " · photos and videos" : ""}">
${firstPhoto ? `<meta property="og:image" content="${esc(firstPhoto)}">` : ""}
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #f4f1ec; color: #23221e; font: 16px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif; }
  main { max-width: 40rem; margin: 0 auto; padding: 20px 16px 40px; }
  .brand { font-size: 13px; font-weight: 600; color: #7b766b; letter-spacing: .01em; }
  h1 { margin: 4px 0 2px; font-size: 26px; line-height: 1.2; letter-spacing: -.02em; }
  .sub { margin: 0 0 18px; color: #6f6a60; font-size: 15px; }
  .job { background: #fff; border: 1px solid #e6e0d6; border-radius: 16px; padding: 14px 16px 6px; margin: 0 0 14px; }
  h2 { margin: 0; font-size: 18px; letter-spacing: -.01em; }
  .addr { display: inline-block; margin: 2px 0 6px; color: #2650cf; font-size: 14px; text-decoration: none; }
  ol { margin: 0; padding: 0 0 0 22px; }
  li { padding: 10px 0; border-top: 1px solid #efeae2; }
  li:first-child { border-top: 0; }
  li::marker { color: #9a948a; font-weight: 600; }
  .what { font-size: 16px; }
  .where { color: #6f6a60; font-size: 14px; }
  .media { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 8px; margin-top: 8px; }
  .media img, .media video { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 10px; background: #ece7df; }
  .media a { display: block; }
  .none { background: #fff; border: 1px solid #e6e0d6; border-radius: 16px; padding: 18px 16px; color: #6f6a60; }
</style></head>
<body><main>
  <div class="brand">Cobblestone</div>
  <h1>Touch-ups for ${esc(o.name)}</h1>
  <p class="sub">${esc(sub)}</p>
  ${n ? jobs : ""}
</main></body></html>`;
}

/* ---------------- what's his, from the company's records ---------------- */
async function rows(collection: string, ids?: string[]): Promise<{ id: string; data: any }[]> {
  const out: { id: string; data: any }[] = [];
  for (let from = 0; from < 20000; from += 1000) {
    let q = db().from("tileos_records").select("id,data").eq("collection", collection);
    if (ids) q = q.in("id", ids.slice(0, 500));
    const { data, error } = await q.order("id").range(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < 1000 || ids) break;
  }
  return out.filter((r) => r.data && !String(r.id).startsWith("__"));
}
const isVideo = (f: { name?: string; type?: string }) => /^video\//i.test(f.type || "") || /\.(mov|mp4|m4v|webm|3gp)$/i.test(f.name || "");
/** his first name — the way the list says it ("Hi Jose") */
const nameOf = (who: string, m?: { first?: string }) => String(m?.first || "").trim() || who.charAt(0).toUpperCase() + who.slice(1);

/** the page for a link — or a plain "not here" when the link isn't a real one */
export async function listPage(token: string): Promise<Response> {
  const html = (body: string, status = 200) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });
  const who = whoOfToken(token);
  if (!who) return html(renderNone(), 404);
  try {
    const punch = (await rows("punch")).map((r) => r.data).filter((p) => p.owner === who && (p.status === "open" || p.status === "working"));
    const jobIds = [...new Set(punch.map((p) => String(p.jobId)))];
    const [jobs, team] = await Promise.all([jobIds.length ? rows("jobs", jobIds) : Promise.resolve([]), rows("team", [who])]);
    const mediaIds = [...new Set(punch.flatMap((p) => (Array.isArray(p.media) ? p.media : []).map(String)))];
    const files = mediaIds.length ? (await rows("files", mediaIds)).map((r) => r.data).filter((f) => f?.path) : [];
    /* each photo and video: a link good for a week */
    const paths = files.map((f) => String(f.path));
    const urls = new Map<string, string>();
    if (paths.length) {
      const { data } = await db().storage.from(BUCKET).createSignedUrls(paths, WEEK);
      (data || []).forEach((d: any) => { if (d?.signedUrl && d?.path) urls.set(d.path, d.signedUrl); });
    }
    const fileOf = new Map(files.map((f) => [String(f.id), f]));
    const jobOf = new Map(jobs.map((r) => [String(r.id), r.data]));
    const list: ListJob[] = jobIds.map((id) => {
      const j = jobOf.get(id) || {};
      return {
        name: String(j.name || "A job"),
        address: j.address ? String(j.address) : undefined,
        items: punch.filter((p) => String(p.jobId) === id).map((p) => ({
          text: String(p.text || ""),
          where: p.where && p.where !== "To place" ? String(p.where) : undefined,
          media: (Array.isArray(p.media) ? p.media : []).map((m: string) => fileOf.get(String(m))).filter(Boolean)
            .map((f: any) => ({ kind: isVideo(f) ? "video" as const : "photo" as const, url: urls.get(String(f.path)) || "" })).filter((m: ListMedia) => m.url),
        })),
      };
    }).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    return html(renderList({ name: nameOf(who, team[0]?.data), jobs: list, day: dayWords() }));
  } catch (e) {
    console.error("list page failed", e);
    return html(renderNone("This list can’t be opened right now. Try again in a minute."), 500);
  }
}
export function renderNone(words = "This link isn’t a list anymore. Ask the office for a new one."): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Cobblestone</title>
<style>body{margin:0;background:#f4f1ec;color:#23221e;font:16px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,sans-serif}main{max-width:40rem;margin:0 auto;padding:28px 16px}.brand{font-size:13px;font-weight:600;color:#7b766b}p{background:#fff;border:1px solid #e6e0d6;border-radius:16px;padding:18px 16px;color:#6f6a60}</style></head>
<body><main><div class="brand">Cobblestone</div><p>${esc(words)}</p></main></body></html>`;
}
