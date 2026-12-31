/* (Dec 27) Each message that comes to the office's WhatsApp, given to the one it's for (lib/wasort) — every minute, before
 * the phones are told, so only that person's phone rings. The company's AI reads it, with the talk before it; without it,
 * the words that say it outright. A voice note is written down first. What the office answers in a money talk stays with
 * the same few people. Tested without a database (.work/sp/win57/wasort.test.ts). */
import { guessTopic, readSort, sortPrompt, whoGets, type WaTopic, type WaWho } from "./wasort";
import { filesOf, guessJob, whoIs, type WaData, type WaMsg } from "./wajob";
import type { Io } from "./wamedia.server";

export type SortIo = Pick<Io, "notice" | "recent" | "save" | "records" | "get"> & {
  rules(): Promise<{ who?: WaWho; pay?: string }>;
  /** one quick question to the company's AI — null when it doesn't answer */
  ask(prompt: string): Promise<string | null>;
  /** a voice note in words */
  hear(audio: Uint8Array, type: string): Promise<string>;
};
const MODEL = "google/gemini-2.5-flash";
const FAST = { model: "google/gemini-3.5-flash", reasoning_effort: "minimal" };
const GATEWAY = process.env["LOVABLE_AI_GATEWAY_URL"] || "https://ai.gateway.lovable.dev/v1/chat/completions";
const soon = <T,>(p: Promise<T>, ms: number, or: T) => Promise.race([p.catch(() => or), new Promise<T>((r) => setTimeout(() => r(or), ms))]);

/** (Dec 30) the emails ask the same way (lib/mailin.server) */
export const sortIo = () => real();
async function real(): Promise<SortIo> {
  const { waIo } = await import("./wamedia.server");
  const { rulesNow } = await import("./remind.server");
  const io = await waIo();
  const key = process.env["LOVABLE_API_KEY"] || "";
  return {
    ...io,
    async rules() { const r: any = await rulesNow().catch(() => ({})); return { who: r.waWho, pay: r.autoWho?.["pay-review"] }; },
    async ask(prompt) {
      if (!key) return null;
      const call = (b: Record<string, unknown>) => fetch(GATEWAY, { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ ...b, messages: [{ role: "user", content: prompt }] }), signal: AbortSignal.timeout(8000) });
      let r = await call(FAST);
      if ([400, 404, 422].includes(r.status)) r = await call({ model: MODEL });
      if (!r.ok) return null;
      const j: any = await r.json().catch(() => null);
      return String(j?.choices?.[0]?.message?.content || "") || null;
    },
    async hear(audio, type) {
      if (!key) return "";
      const kind = type.split(";")[0], ext = /^video\/.*mp4|quicktime/.test(kind) ? "mp4" : /mp4|m4a|aac/.test(kind) ? "m4a" : /webm/.test(kind) ? "webm" : /mpeg/.test(kind) ? "mp3" : /wav/.test(kind) ? "wav" : "ogg";
      const fd = new FormData();
      fd.append("file", new Blob([audio as BlobPart], { type: kind || "audio/ogg" }), `note.${ext}`);
      fd.append("model", "openai/gpt-4o-mini-transcribe");
      fd.append("response_format", "json");
      const r = await fetch(`${GATEWAY.replace(/\/chat\/completions\/?$/, "")}/audio/transcriptions`, { method: "POST", headers: { Authorization: `Bearer ${key}`, "Lovable-API-Key": key }, body: fd, signal: AbortSignal.timeout(15_000) });
      if (!r.ok) return "";
      const j: any = await r.json().catch(() => null);
      return typeof j?.text === "string" ? j.text.trim() : "";
    },
  };
}

const isVoice = (wa: any) => /audio|voice/.test(String(wa?.type || wa?.media?.[0]?.type || ""));
const wordsOf = (wa: any) => String(wa?.heard || wa?.body || "").trim();
const last10 = (p?: string) => String(p || "").replace(/\D/g, "").slice(-10);

export async function waSortNow(given?: SortIo, now = Date.now()): Promise<{ sorted: number }> {
  const io = given || (await real());
  const rows = await io.recent(2);
  const age = (r: { data: any; updated_at: string }) => now - Date.parse(r.data?.wa?.at || r.updated_at);
  /* (only what just came: the older ones stay as they were) */
  const open = rows.filter((r) => r.data?.wa && !r.data.wa.topic && !r.data.wa.waiting && age(r) < 3 * 3600e3 && (r.data.wa.echo ? !r.data.for : true)).sort((a, b) => age(b) - age(a));
  if (!open.length) return { sorted: 0 };
  const [recs, rules] = await Promise.all([io.records(["jobs", "clients", "team", "crewDays"]), io.rules()]);
  const pick = (c: string) => recs.filter((r) => r.collection === c);
  const D: WaData = { jobs: Object.fromEntries(pick("jobs").map((r) => [r.id, { ...r.data, id: r.id }])), clients: Object.fromEntries(pick("clients").map((r) => [r.id, r.data])), team: pick("team").map((r) => ({ ...r.data, key: r.data?.key || r.id })), crewDays: Object.fromEntries(pick("crewDays").map((r) => [r.id, r.data])) };
  const chat = (phone: string) => rows.filter((r) => last10(r.data?.wa?.from) === last10(phone)).sort((a, b) => age(b) - age(a));
  const all = rows.map((r) => ({ id: r.id, jobId: r.data?.jobId, wa: r.data?.wa || {} })) as WaMsg[];
  let sorted = 0, asked = 0;
  for (const row of open) {
    const wa = row.data.wa;
    const talk = chat(wa.from);
    const before = talk.filter((r) => age(r) > age(row));
    /* ours, answered from the phone or from here: with the talk it's in (a bill's stays with the same few) */
    if (wa.echo) {
      const theirs = [...before].reverse().find((r) => !r.data.wa.echo && r.data.wa.topic);
      if (!theirs || age(theirs) - age(row) > 48 * 3600e3) continue;
      if (theirs.data.for && await io.save(row, { ...row.data, for: theirs.data.for, kind: theirs.data.kind, wa: { ...wa, topic: theirs.data.wa.topic } })) sorted++;
      continue;
    }
    if (asked >= 6) break;
    let heard = "";
    if (!wordsOf(wa) && isVoice(wa)) {
      const f = filesOf(wa).find((x) => /^audio\//i.test(x.type));
      /* its sound isn't here yet: a few minutes more */
      if (!f && age(row) < 4 * 60e3) continue;
      const bytes = f ? await io.get(f.path).catch(() => null) : null;
      if (bytes && bytes.length < 8_000_000) heard = await soon(io.hear(bytes, f!.type), 16_000, "");
    }
    const words = heard || wordsOf(wa);
    const who = whoIs(D, wa.from);
    const job = row.data.jobId || guessJob(D, { id: row.id, jobId: row.data.jobId, wa: { ...wa, ...(heard ? { heard } : {}) } }, all.filter((m) => last10(m.wa.from) === last10(wa.from))).job;
    let topic: WaTopic;
    if (!words) topic = "job"; /* a photo or a video by itself: it's from the site */
    else {
      asked++;
      const lines = before.slice(-6).map((r) => `${r.data.wa.echo ? "Office" : "They"}: ${wordsOf(r.data.wa).replace(/\s+/g, " ").slice(0, 240) || "(a photo or a video)"}`);
      const role = Object.values(D.jobs).flatMap((j) => j.contacts || []).find((x) => last10(x.phone) === last10(wa.from))?.role;
      const said = await soon(io.ask(sortPrompt({ words, who: [who.name || wa.name || "Someone new", who.role === "crew" ? "one of our installers" : who.key ? "from our own office" : role].filter(Boolean).join(", "), before: lines, job: job ? D.jobs[job]?.name : undefined })), 9000, null);
      topic = (said && readSort(said)) || guessTopic(words) || (job || who.key || who.jobs.length ? "job" : "unsure");
    }
    const g = whoGets(topic, { team: D.team, rules: rules.who, site: job ? D.jobs[job]?.site : undefined, from: who.key, fromRole: who.role, pay: rules.pay });
    if (!g) continue;
    for (let n = 0; n < 3; n++) {
      const cur = n ? await io.notice(row.id) : row;
      if (!cur?.data?.wa || (n && cur.data.wa.topic)) break;
      const data = { ...cur.data, ...(g.for ? { for: g.for, kind: "money" } : {}), wa: { ...cur.data.wa, topic, whose: g.to, ...(who.name ? { known: who.name } : {}), ...(heard && !cur.data.wa.heard ? { heard } : {}) } };
      if (await io.save(cur, data)) { row.data = data; sorted++; break; }
    }
  }
  return { sorted };
}
