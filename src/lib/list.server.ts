/* (Dec 8) An installer's list on a page of its own — the link that goes with his list on WhatsApp. No sign-in: the
 * link itself is the key (his name and a code only the server can make). It shows his list as it was sent: on each
 * job what's still to install, his touch-ups — what, where, its photos and videos (good for a week from when the page
 * is opened) and a Done button — and his to-dos. Done: the touch-up is fixed, to be checked (the office's app sees it
 * right away; the site manager gets it to check). A list sent before this: his touch-ups. Nothing else of the
 * company's is on it. */
import { createHmac, timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { cleanSentList, type SentList } from "./listtypes";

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

/* ---------------- the list as it was sent ---------------- */
const keptAt = (who: string) => `lists/${who}.json`;
/** keep his list as it's sent (the newest one is the page) */
export async function saveList(who: string, list: SentList): Promise<void> {
  const blob = new Blob([JSON.stringify({ ...list, sentAt: new Date().toISOString() })], { type: "application/json" });
  const { error } = await db().storage.from(BUCKET).upload(keptAt(who), blob, { upsert: true, contentType: "application/json", cacheControl: "0" });
  if (error) throw new Error(error.message);
}
async function loadList(who: string): Promise<SentList | null> {
  const { data, error } = await db().storage.from(BUCKET).download(keptAt(who));
  if (error || !data) return null;
  try { return cleanSentList(JSON.parse(await data.text())) || null; } catch { return null; }
}

/* ---------------- the page ---------------- */
export type ListMedia = { kind: "photo" | "video"; url: string };
export type ListItem = { kind: "room" | "touch" | "todo"; text: string; where?: string; when?: string; late?: boolean; media: ListMedia[]; /** a touch-up: its id (Done) */ id?: string; /** done: he said so (to be checked), or checked */ done?: "his" | "checked"; /** he can take his Done back */ undo?: boolean };
export type ListJob = { name: string; address?: string; finish?: string; items: ListItem[] };
const esc = (x: unknown) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const mapsTo = (a: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a)}`;
const dayWords = () => { try { return new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" }).format(new Date()); } catch { return ""; } };
const cap = (x: string) => (x ? x.charAt(0).toUpperCase() + x.slice(1) : x);

/** the page, in words and pictures — the same look as Tile OS: plain, calm, one column on a phone */
export function renderList(o: { name: string; jobs: ListJob[]; day?: string }): string {
  const all = o.jobs.flatMap((j) => j.items);
  const left = all.filter((i) => !i.done).length;
  const media = all.flatMap((i) => i.media);
  const firstPhoto = media.find((m) => m.kind === "photo")?.url;
  const busy = o.jobs.filter((j) => j.items.some((i) => !i.done)).length;
  const sub = !all.length ? "Nothing open right now. Thank you!" : left ? `${left} to do on ${busy} ${busy === 1 ? "job" : "jobs"}${o.day ? ` · ${o.day}` : ""}` : "All done. Thank you! The office checks them next.";
  const photos = (i: ListItem) => (i.media.length ? `<div class="media">${i.media.map((m) => m.kind === "video"
    ? `<video controls playsinline preload="metadata" src="${esc(m.url)}"></video>`
    : `<a href="${esc(m.url)}"><img src="${esc(m.url)}" alt="" loading="lazy"></a>`).join("")}</div>` : "");
  const meta = (i: ListItem) => {
    const bits = [i.where ? esc(i.where) : "", i.when ? `<span class="${i.late ? "late" : ""}">${esc(i.when)}</span>` : ""].filter(Boolean);
    return bits.length ? `<div class="meta">${bits.join(" · ")}</div>` : "";
  };
  const item = (i: ListItem) => {
    if (i.kind !== "touch" || !i.id) return `<li class="plain"><div class="what">${esc(i.text)}</div>${meta(i)}</li>`;
    const id = esc(i.id);
    return `<li class="item${i.done ? " done" : ""}" id="i-${id}">
          <div class="row">
            <div class="txt"><div class="what">${esc(i.text)}</div>${meta(i)}</div>
            ${i.done
              ? `<div class="ok"><span class="tick" aria-hidden="true">&#10003;</span>${i.done === "checked" ? "Done · checked" : "Done"}</div>`
              : `<form method="post"><input type="hidden" name="done" value="${id}"><button type="submit" class="btn">Done</button></form>`}
          </div>
          ${photos(i)}
          ${i.done === "his" && i.undo ? `<form method="post" class="undo"><input type="hidden" name="undo" value="${id}"><button type="submit">Not done yet? Take it back</button></form>` : ""}
        </li>`;
  };
  const part = (label: string, items: ListItem[], many: boolean) => (items.length ? `${many ? `<h3>${esc(label)}</h3>` : ""}<ul>${items.map(item).join("")}</ul>` : "");
  const jobs = o.jobs.map((j) => {
    const rooms = j.items.filter((i) => i.kind === "room");
    const touch = j.items.filter((i) => i.kind === "touch");
    const todo = j.items.filter((i) => i.kind === "todo");
    const many = [rooms, touch, todo].filter((x) => x.length).length > 1;
    return `
    <section class="job">
      <h2>${esc(j.name)}</h2>
      ${j.address || j.finish ? `<div class="sub2">${j.address ? `<a class="addr" href="${esc(mapsTo(j.address))}">${esc(j.address)}</a>` : ""}${j.address && j.finish ? " · " : ""}${j.finish ? `Finish by ${esc(j.finish)}` : ""}</div>` : ""}
      ${part("Still to install", rooms, many)}${part("Touch-ups", touch, many)}${part("To do", todo, many)}
    </section>`;
  }).join("");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex">
<title>${esc(o.name)}’s list · Cobblestone</title>
<meta property="og:title" content="${esc(o.name)}’s list · Cobblestone">
<meta property="og:description" content="${esc(sub)}${media.length ? " · photos and videos" : ""}">
${firstPhoto ? `<meta property="og:image" content="${esc(firstPhoto)}">` : ""}
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #f4f1ec; color: #23221e; font: 16px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif; -webkit-text-size-adjust: 100%; }
  main { max-width: 40rem; margin: 0 auto; padding: 20px 16px 40px; }
  .brand { font-size: 13px; font-weight: 600; color: #7b766b; letter-spacing: .01em; }
  h1 { margin: 4px 0 2px; font-size: 26px; line-height: 1.2; letter-spacing: -.02em; }
  .sub { margin: 0 0 18px; color: #6f6a60; font-size: 15px; }
  .job { background: #fff; border: 1px solid #e6e0d6; border-radius: 16px; padding: 14px 16px 8px; margin: 0 0 14px; }
  h2 { margin: 0; font-size: 18px; letter-spacing: -.01em; }
  .sub2 { margin: 2px 0 4px; color: #6f6a60; font-size: 14px; }
  .addr { color: #2650cf; text-decoration: none; }
  h3 { margin: 12px 0 0; font-size: 13px; font-weight: 600; color: #7b766b; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { padding: 11px 0; border-top: 1px solid #efeae2; }
  h2 + ul li:first-child, .sub2 + ul li:first-child, h3 + ul li:first-child { border-top: 0; }
  .row { display: flex; align-items: flex-start; gap: 12px; }
  .txt { min-width: 0; flex: 1; }
  .what { font-size: 16px; }
  .meta { color: #6f6a60; font-size: 14px; }
  .late { color: #c2410c; font-weight: 600; white-space: nowrap; }
  .plain .what { color: #3a3833; }
  .btn { appearance: none; border: 0; border-radius: 10px; background: #2650cf; color: #fff; font-family: inherit; font-size: 15px; font-weight: 600; line-height: 1; padding: 11px 18px; min-height: 42px; cursor: pointer; }
  .btn:active { background: #1f43ad; }
  .done .what { color: #8b867c; text-decoration: line-through; text-decoration-color: #b8b2a7; }
  .ok { display: inline-flex; align-items: center; gap: 6px; color: #1f6b45; font-weight: 600; font-size: 15px; white-space: nowrap; padding-top: 1px; }
  .tick { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; border-radius: 999px; background: #2c8a5b; color: #fff; font-size: 13px; }
  .undo { margin-top: 6px; }
  .undo button { appearance: none; border: 0; background: none; padding: 4px 0; color: #2650cf; font-family: inherit; font-size: 14px; font-weight: 500; line-height: 1.2; cursor: pointer; }
  .media { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 8px; margin-top: 8px; }
  .media img, .media video { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 10px; background: #ece7df; }
  .media a { display: block; }
  .foot { margin: 6px 2px 0; color: #8b867c; font-size: 13px; }
</style></head>
<body><main>
  <div class="brand">Cobblestone</div>
  <h1>${esc(o.name)}’s list</h1>
  <p class="sub">${esc(sub)}</p>
  ${all.length ? jobs : ""}
  ${all.some((i) => i.kind === "touch") ? `<p class="foot">Tap Done when one is finished. The office sees it right away.</p>` : ""}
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
const openNow = (p: any) => p?.status === "open" || p?.status === "working";
const doneOf = (p: any): ListItem["done"] => (p?.status === "verified" ? "checked" : p?.status === "verify" ? "his" : undefined);

/** each photo and video of these touch-ups: a link good for a week */
async function mediaOf(punch: any[]): Promise<(p: any) => ListMedia[]> {
  const ids = [...new Set(punch.flatMap((p) => (Array.isArray(p.media) ? p.media : []).map(String)))];
  const files = ids.length ? (await rows("files", ids)).map((r) => r.data).filter((f) => f?.path) : [];
  const paths = files.map((f) => String(f.path));
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data } = await db().storage.from(BUCKET).createSignedUrls(paths, WEEK);
    (data || []).forEach((d: any) => { if (d?.signedUrl && d?.path) urls.set(d.path, d.signedUrl); });
  }
  const fileOf = new Map(files.map((f) => [String(f.id), f]));
  return (p) => (Array.isArray(p.media) ? p.media : []).map((m: string) => fileOf.get(String(m))).filter(Boolean)
    .map((f: any) => ({ kind: isVideo(f) ? "video" as const : "photo" as const, url: urls.get(String(f.path)) || "" })).filter((m: ListMedia) => m.url);
}

const page = (body: string, status = 200) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });

/** the page for a link — or a plain "not here" when the link isn't a real one */
export async function listPage(token: string): Promise<Response> {
  const who = whoOfToken(token);
  if (!who) return page(renderNone(), 404);
  try {
    const sent = await loadList(who).catch(() => null);
    const team = await rows("team", [who]).catch(() => []);
    if (sent && sent.jobs.length) {
      /* his list as it was sent: each touch-up as it is now (done, its photos and videos); one taken off since isn't */
      const ids = [...new Set(sent.jobs.flatMap((j) => j.lines.map((l) => l.punch).filter((x): x is string => !!x)))];
      const live = ids.length ? await rows("punch", ids) : [];
      const byId = new Map(live.map((r) => [String(r.data?.id ?? r.id), r.data]));
      const media = await mediaOf(live.map((r) => r.data));
      const jobs: ListJob[] = sent.jobs.map((j) => ({
        name: j.name, address: j.address, finish: j.finish,
        items: j.lines.flatMap((l): ListItem[] => {
          if (l.kind !== "touch" || !l.punch) return [{ kind: l.kind === "touch" ? "todo" : l.kind, text: l.what, when: l.when, late: l.late, media: [] }];
          const p = byId.get(l.punch);
          if (!p) return [];
          const done = doneOf(p);
          return [{ kind: "touch", id: l.punch, text: cap(String(p.text || l.what).trim()), where: p.where && p.where !== "To place" ? String(p.where) : l.where, when: done ? undefined : l.when, late: !done && l.late, media: media(p), done, undo: done === "his" && p.byLinkWho === who }];
        }),
      })).filter((j) => j.items.length);
      return page(renderList({ name: sent.name || nameOf(who, team[0]?.data), jobs, day: dayWords() }));
    }
    /* sent before the list was kept: his touch-ups, still to fix (and the ones he's just said are done) */
    const punch = (await rows("punch")).map((r) => r.data).filter((p) => p.owner === who && (openNow(p) || (p.status === "verify" && p.byLinkWho === who)));
    const jobIds = [...new Set(punch.map((p) => String(p.jobId)))];
    const jobs = jobIds.length ? await rows("jobs", jobIds) : [];
    const media = await mediaOf(punch);
    const jobOf = new Map(jobs.map((r) => [String(r.id), r.data]));
    const list: ListJob[] = jobIds.map((id) => {
      const j = jobOf.get(id) || {};
      return {
        name: String(j.name || "A job"),
        address: j.address && j.address !== j.name ? String(j.address) : undefined,
        items: punch.filter((p) => String(p.jobId) === id).map((p): ListItem => {
          const done = doneOf(p);
          return { kind: "touch", id: String(p.id), text: cap(String(p.text || "").trim()), where: p.where && p.where !== "To place" ? String(p.where) : undefined, media: media(p), done, undo: done === "his" };
        }),
      };
    }).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    return page(renderList({ name: nameOf(who, team[0]?.data), jobs: list, day: dayWords() }));
  } catch (e) {
    console.error("list page failed", e);
    return page(renderNone("This list can’t be opened right now. Try again in a minute."), 500);
  }
}

/** (Dec 8) he tapped Done on a touch-up (or took it back): it's fixed, to be checked — on his list only (one that was
 *  sent him, or his). Then back to the page, on that touch-up */
export async function listTick(token: string, form: { done?: string; undo?: string }): Promise<Response> {
  const who = whoOfToken(token);
  if (!who) return page(renderNone(), 404);
  const id = String(form.done || form.undo || "");
  const back = new Response(null, { status: 303, headers: { location: `/l/${encodeURIComponent(token)}${/^[\w.:-]{1,80}$/.test(id) ? `#i-${encodeURIComponent(id)}` : ""}`, "cache-control": "no-store" } });
  if (!/^[\w.:-]{1,80}$/.test(id)) return back;
  try {
    const sent = await loadList(who).catch(() => null);
    const onHis = !!sent?.jobs.some((j) => j.lines.some((l) => l.punch === id));
    const [row] = await rows("punch", [id]);
    const p = row?.data;
    if (!p || !(onHis || p.owner === who)) return back;
    let next: any = null;
    if (form.done && openNow(p)) next = { ...p, status: "verify", byLink: new Date().toISOString(), byLinkWho: who, byLinkFrom: p.status };
    else if (form.undo && p.status === "verify" && p.byLinkWho === who) {
      next = { ...p, status: p.byLinkFrom === "working" ? "working" : "open" };
      delete next.byLink; delete next.byLinkWho; delete next.byLinkFrom; delete next.byLinkSeen;
    }
    if (next) {
      const { error } = await db().from("tileos_records").update({ data: next, client_id: "list-link", updated_at: new Date().toISOString() }).eq("collection", "punch").eq("id", row.id);
      if (error) throw new Error(error.message);
    }
  } catch (e) {
    console.error("list tick failed", e);
  }
  return back;
}
export function renderNone(words = "This link isn’t a list anymore. Ask the office for a new one."): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Cobblestone</title>
<style>body{margin:0;background:#f4f1ec;color:#23221e;font:16px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,sans-serif}main{max-width:40rem;margin:0 auto;padding:28px 16px}.brand{font-size:13px;font-weight:600;color:#7b766b}p{background:#fff;border:1px solid #e6e0d6;border-radius:16px;padding:18px 16px;color:#6f6a60}</style></head>
<body><main><div class="brand">Cobblestone</div><p>${esc(words)}</p></main></body></html>`;
}
