/* (Dec 31, 8:03, Jacob: "you have to manually create a task from it… People forget, instead the system should do things on their own") The to-dos in
 * what came on WhatsApp, made on the server: every minute, whether or not anyone has Tile OS open (it used to take an open screen), and right away
 * when someone does (waTodo). Someone's messages are read together, once he has stopped writing for a moment: a voice note and what's said in a
 * video in words first, with what was said before, what the office answered since and what's open already (lib/watodo asks and checks). Each
 * message is taken first, so two turns at once never make it twice, and a turn that was cut off is done over without doubling. What the messages
 * say is done, or was answered, is closed. The AI doesn't answer: tried again, further and further apart, and after six minutes an open screen
 * does it the way it did (features/wain). Tested without a database (checks/todos) */
import { SMALL, filesOf, guessJob, isPic, isVid, whoIs, withFiles, type WaData, type WaFile, type WaMsg } from "./wajob";
import { bossOf, closed, keyOf, makeRows, matesOf, mdOf, readTodos, clockOf, todoPrompt, type Asked, type Line, type OpenTodo } from "./watodo";
import type { Io } from "./wamedia.server";
import type { WaWho } from "./wasort";

type Row = { id: string; data: any; updated_at: string };
type Rec = Row & { collection: string };
export type TodoIo = Pick<Io, "notice" | "save" | "add" | "note" | "get"> & {
  /** there's an AI to ask */ can: boolean;
  recent(days: number): Promise<Row[]>;
  records(collections: string[]): Promise<Rec[]>;
  rules(): Promise<{ who?: WaWho }>;
  ask(prompt: string): Promise<string | null>;
  hear(sound: Uint8Array, type: string): Promise<string>;
  /** one of a message's files, kept now */ keep(id: string, i: number): Promise<WaFile | null>;
  /** changed only if nobody changed it since it was read */ edit(collection: string, row: Row, data: any): Promise<boolean>;
};
const MIN = 60_000, HOUR = 60 * MIN;
/** he may be writing on: this quiet first, but never longer than that */
const QUIET = 25_000, LONGEST = 3 * MIN;
/** taken, and never finished: the server's own turn, a screen's */
const CUT = 3 * MIN, SCREEN = 15 * MIN;
/** its sound isn't here yet: that long */
const SOUND = 6 * MIN;
/** the AI didn't answer: when it's asked again */
const AGAIN = [1, 2, 5, 10, 20, 40, 60, 120].map((m) => m * MIN);
const BIG = 20_000_000;
const ten = (p?: string) => String(p || "").replace(/\D/g, "").slice(-10);
const at = (r: Row) => Date.parse(r.data.wa.at || r.updated_at);
const said = (wa: any) => [wa.body, wa.heard].map((x) => String(x || "").trim()).filter((x, i, l) => x && l.indexOf(x) === i).join(". ");
const kindOf = (wa: any) => String(wa.type || wa.media?.[0]?.type || "");
const voice = (wa: any) => /audio|voice/.test(kindOf(wa)), video = (wa: any) => /video/.test(kindOf(wa));
const what = (wa: any) => (voice(wa) ? "a voice note" : video(wa) ? "a video" : /image|photo/.test(kindOf(wa)) ? "a photo" : /sticker/.test(kindOf(wa)) ? "a sticker" : (wa.media || []).length ? "a file" : "");
const phoneShown = (p?: string) => { const d = ten(p); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : ""; };

/** still to be read, and nobody is on it */
export function toRead(r: Row, now: number): boolean {
  const wa = r.data?.wa;
  if (!wa || wa.echo || wa.done || wa.pick || wa.waiting || now - at(r) > 24 * HOUR) return false;
  /* (a turn that was cut off counts as a try: over again further and further apart, never every few minutes all day) */
  if (wa.claimed) return (wa.todoTries || 0) <= AGAIN.length && now - Date.parse(wa.claimed) > (wa.claimBy === "server" ? Math.max(CUT, AGAIN[(wa.todoTries || 1) - 1]) : SCREEN);
  return !wa.todoTries || (wa.todoTries <= AGAIN.length && now - Date.parse(wa.todoAt) >= AGAIN[wa.todoTries - 1]);
}
/** what the office wrote, on the phone or from here: maybe an answer to something that's on a list */
const toLook = (r: Row, now: number) => !!r.data.wa.echo && !r.data.wa.looked && !r.data.wa.waiting && !r.data.wa.ask && !r.data.wa.msg && !r.data.wa.form && now - at(r) < 3 * HOUR;

export async function waTodoNow(given?: TodoIo, now = Date.now()): Promise<{ can: boolean; made: number; closed: number; left: number }> {
  const io = given || (await real()), out = { can: io.can, made: 0, closed: 0, left: 0 };
  if (!io.can) return out;
  const chats = new Map<string, Row[]>();
  for (const r of await io.recent(7)) if (r.data?.wa && !/^wa\.try/.test(r.id) && ten(r.data.wa.from).length === 10) { const k = ten(r.data.wa.from); chats.set(k, [...(chats.get(k) || []), r]); }
  const work = [...chats].map(([phone, l]) => ({ phone, all: l.sort((a, b) => at(a) - at(b)), fresh: l.filter((r) => toRead(r, now)), ours: l.filter((r) => toLook(r, now)) })).filter((c) => {
    if (!c.fresh.length && !c.ours.length) return false;
    const t = [...c.fresh, ...c.ours].map(at);
    if (now - Math.max(...t) >= QUIET || now - Math.min(...t) >= LONGEST) return true;
    out.left++;
    return false;
  });
  if (!work.length) return out;
  const [recs, rules] = await Promise.all([io.records(["jobs", "clients", "team", "crewDays", "tasks", "leads"]), io.rules().catch(() => ({}) as { who?: WaWho })]);
  /* a few talks at a time: the rest the next minute */
  out.left += Math.max(0, work.length - 4);
  await Promise.all(work.slice(0, 4).map((c) => oneTalk(io, c, recs, rules.who, now, out).catch((e) => { console.error("whatsapp: its to-dos", e); out.left++; })));
  return out;
}

async function oneTalk(io: TodoIo, c: { phone: string; all: Row[]; fresh: Row[]; ours: Row[] }, recs: Rec[], picked: WaWho | undefined, now: number, out: { made: number; closed: number; left: number }) {
  const pick = (k: string) => recs.filter((r) => r.collection === k), iso = new Date(now).toISOString();
  /** a message as it is by now, changed: only if nobody else is on it */
  const put = async (id: string, first: Row | null, change: (wa: any, data: any) => any | null) => { for (let n = 0; n < 4; n++) { const cur = n || !first ? await io.notice(id) : first; if (!cur?.data?.wa) return null; const data = change(cur.data.wa, cur.data); if (!data) return null; if (await io.save(cur as any, data)) return data; } return null; };
  /* 1. taken: another turn (or a screen) at the same moment gets none of them */
  const mine: { id: string; data: any; files: WaFile[] }[] = [];
  for (const r of c.fresh) { const data = await put(r.id, r, (wa, d) => (toRead({ id: r.id, data: d, updated_at: r.updated_at }, now) ? { ...d, wa: { ...wa, claimed: iso, claimBy: "server", ...(wa.claimed ? { todoTries: (Number(wa.todoTries) || 0) + 1, todoAt: iso } : {}) } } : null)); if (data) mine.push({ id: r.id, data, files: [] }); }
  const free = (tried: boolean) => Promise.all(mine.map((m) => put(m.id, null, (wa, d) => { const { claimed: _c, claimBy: _b, ...rest } = wa; return { ...d, wa: { ...rest, ...(m.data.wa.heard ? { heard: m.data.wa.heard } : {}), ...(tried ? { todoTries: (Number(wa.todoTries) || 0) + 1, todoAt: iso } : {}) } }; })));
  if (c.fresh.length && !mine.length && !c.ours.length) return;
  /* 2. a voice note, and what's said in a video, in words */
  for (const m of mine) {
    const wa = m.data.wa;
    if (wa.heard || !(voice(wa) || video(wa))) continue;
    const i = Math.max(0, (wa.media || []).findIndex((x: any) => /audio|voice|video/.test(String(x?.type || "")))), f = filesOf(wa).find((x) => x.i === i) || (await io.keep(m.id, i).catch(() => null)), age = now - Date.parse(wa.at || iso);
    if (!f) { if (!said(wa) && age < SOUND) { await free(false); out.left++; return; } continue; }
    if (!filesOf(wa).some((x) => x.i === i)) m.files.push(f);
    const bytes = (f.size || 0) < BIG ? await io.get(f.path).catch(() => null) : null;
    if (bytes && bytes.length < BIG) { const t = (await io.hear(bytes, f.type).catch(() => "")).trim(); if (t) { wa.heard = t.slice(0, 4000); /* kept right away: a turn cut off after this doesn't listen again */ await put(m.id, null, (w, d) => ({ ...d, wa: { ...w, heard: wa.heard } })); } }
  }
  /* 3. who it is, and which job */
  const D: WaData = { jobs: Object.fromEntries(pick("jobs").map((r) => [r.id, { ...r.data, id: r.id }])), clients: Object.fromEntries(pick("clients").map((r) => [r.id, r.data])), team: pick("team").map((r) => ({ ...r.data, key: r.data?.key || r.id })), crewDays: Object.fromEntries(pick("crewDays").map((r) => [r.id, r.data])) };
  const { dueDay, localAt } = await import("./remind.server"), here = localAt("America/New_York", new Date(now));
  const who = whoIs(D, c.phone), chat = c.all.map((r) => ({ id: r.id, jobId: r.data.jobId, wa: mine.find((m) => m.id === r.id)?.data.wa || r.data.wa })) as WaMsg[], last = mine[mine.length - 1] || c.ours[c.ours.length - 1];
  const about = [...mine, ...c.ours].map((m) => m.data.jobId).filter((id) => id && D.jobs[id]).pop() || guessJob(D, { id: last.id, wa: last.data.wa }, chat).job, job = about ? D.jobs[about] : undefined;
  const mates = matesOf(D.team as any), boss = bossOf(mates), key = who.key && mates.some((m) => m.key === who.key) ? who.key : undefined;
  const contact = job?.contacts?.find((x) => ten(x.phone) === c.phone) || Object.values(D.jobs).flatMap((j) => j.contacts || []).find((x) => ten(x.phone) === c.phone), client = Object.entries(D.clients).find(([, x]) => ten(x?.phone) === c.phone || (x?.contacts || []).some((k) => ten(k?.phone) === c.phone));
  const his = c.all.map((r) => String(r.data.wa.echo ? "" : r.data.wa.name || "")).filter(Boolean).pop() || "", name = who.name || his || phoneShown(c.phone) || "Someone", first = /^[(+\d]/.test(name) ? "They" : name.split(" ")[0];
  const names = who.jobs.slice(0, 4).map((id) => D.jobs[id].name).join(", ");
  const part = who.role === "crew" ? `one of our installers${names ? `, on ${names}` : ""}` : key ? "one of our own people" : contact || client ? `${contact?.role || (client ? "a client" : "someone")} (outside of our company)${names ? `, on ${names}` : ""}` : "a number we don't know: not one of ours, and not on any job";
  /* 4. what's open: on this job, from this talk, and (one of ours) on his own list */
  const tasks = pick("tasks").filter((r) => r.data?.title && r.data.state !== "done" && !r.data.paused), from = new Set(c.all.flatMap((r) => r.data.wa.made || []));
  const his1 = (t: any) => !!key && (t.owner === key || (t.also || []).includes(key));
  const list = tasks.filter((r) => (about && r.data.jobId === about) || from.has(r.id) || his1(r.data)).sort((a, b) => Number(from.has(b.id)) - Number(from.has(a.id)) || (b.updated_at || "").localeCompare(a.updated_at || "")).slice(0, 50);
  /* (never one the app keeps by itself, one on a schedule, or something that has to be dropped off) */
  const canClose = new Set(list.filter((r) => { const t = r.data; return !t.step && !t.repeat && !t.everyone && !t.lead && !t.req && (from.has(r.id) || his1(t) || (!who.key && t.jobId === about && t.state === "waiting" && !!t.waitingOn)); }).map((r) => r.id));
  const open: OpenTodo[] = list.map((r) => { const d = dueDay(r.data.due, localAt("America/New_York", new Date(r.updated_at)).day); return { id: r.id, title: String(r.data.title).slice(0, 140), owner: r.data.owner, ...(d ? { due: mdOf(d) } : {}), ...(r.data.state === "waiting" ? { waiting: true } : {}) }; });
  /* 5. the messages, with what the office wrote since */
  const t0 = Math.min(...[...mine.map((m) => Date.parse(m.data.wa.at || iso)), ...c.ours.map(at)]), words = (wa: any) => said(wa).slice(0, 1500);
  const now1 = [...mine.map((m) => ({ t: Date.parse(m.data.wa.at || iso), m })), ...c.all.filter((r) => r.data.wa.echo && !r.data.wa.waiting && at(r) >= t0).map((r) => ({ t: at(r), r }))].sort((a, b) => a.t - b.t) as { t: number; m?: (typeof mine)[number]; r?: Row }[];
  let n = 0;
  const msgs: (typeof mine)[number][] = [], lines: Line[] = now1.map((x) => { if (x.m) { msgs.push(x.m); return { n: ++n, who: first, kind: what(x.m.data.wa), text: words(x.m.data.wa) }; } return { n: 0, who: "The office", kind: what(x.r!.data.wa), text: words(x.r!.data.wa) }; });
  const looked = () => Promise.all(c.ours.map((r) => put(r.id, r, (wa, d) => ({ ...d, wa: { ...wa, looked: true } }))));
  /** what each one came to, on it: read, what it made, its job when it said one */
  const finish = (of: Record<number, string[]>, jobOf: (i: number) => string, tell: { to: string; name: string; phone?: string; text: string }[]) => Promise.all(msgs.map((m, i) => put(m.id, null, (wa, d) => {
    const made = of[i + 1] || [], w = m.data.wa, text = words(w), had = filesOf(wa), files = [...had, ...m.files.filter((f) => !had.some((x) => x.i === f.i))].sort((a, b) => a.i - b.i), j = d.jobId || jobOf(i + 1), { claimBy: _b, ...rest } = wa;
    return { ...d, ...(j ? { jobId: j } : {}), ...(who.key ? { by: who.key } : {}), text: `${name}: ${text || d.text}${made.length ? ` \u00b7 ${made.length === 1 ? "1 to-do" : `${made.length} to-dos`} made` : ""}`,
      wa: { ...rest, done: true, ...(w.heard ? { heard: w.heard } : {}), ...(files.length ? { files, kept: files.map((f) => f.path) } : {}), ...(who.name ? { known: who.name } : {}), ...(!d.jobId && j ? { how: "said" } : {}), made: Array.from(new Set([...(wa.made || []), ...made])), ...(tell.length && i === msgs.length - 1 ? { tell } : {}) } };
  })));
  const theirs = msgs.map((m) => words(m.data.wa)), nothing = theirs.every((t) => !t || SMALL.test(t));
  if (nothing && (!canClose.size || !(c.ours.length || theirs.some(Boolean)))) { await finish({}, () => "", []); await looked(); return; }
  /* 6. made before, and cut off before it said so: those, and nothing new */
  const id0 = msgs[0]?.id || c.ours[0].id, k0 = keyOf(id0), was = pick("tasks").filter((r) => r.id.startsWith(`nw${k0}`)).map((r) => r.id);
  if (was.length) { await finish({ 1: was }, (i) => (i === 1 ? about || "" : ""), []); await looked(); return; }
  /* 7. asked */
  const before = c.all.filter((r) => at(r) < t0 && now - at(r) < 72 * HOUR).slice(-8).map((r) => `${r.data.wa.echo ? "The office" : first}: ${words(r.data.wa).replace(/\s+/g, " ").slice(0, 240) || `(${what(r.data.wa) || "no words"})`}`);
  const DONE = ["complete", "lost"], jobs = Object.values(D.jobs).filter((j) => j.name && !DONE.includes(j.stage || "")).sort((a, b) => Number(who.jobs.includes(b.id)) - Number(who.jobs.includes(a.id)) || a.name.localeCompare(b.name));
  const ask: Asked = { now: here, mates, boss, jobs, clientOf: (j) => D.clients[j.clientId || ""]?.name, from: { name, part }, job, open, before, lines, picked };
  const raw = await io.ask(todoPrompt(ask)).catch((e) => { console.error("whatsapp: the AI didn't answer", e); return null; }), r = raw && readTodos(raw, ask);
  if (!r) { await free(true); out.left++; return; }
  /* (only an answer of ours was looked at: it closes, it never makes) */
  if (!msgs.length) { r.todos = []; r.lead = null; r.tell = []; }
  if (r.lead && (who.key || who.jobs.length)) r.lead = null;
  /* 8. the records. A lead of ours already: his new words go on it */
  const only = msgs.map((m) => m.data.for as string[] | undefined).find((x) => x?.length), whose = msgs.map((m) => m.data.wa.whose as string | undefined).filter(Boolean).pop();
  const lead0 = r.lead ? pick("leads").find((x) => ten(x.data?.phone) === c.phone && !["won", "no"].includes(x.data?.step)) : undefined;
  if (lead0) {
    const l = lead0.data, w = theirs.filter(Boolean).join(" ").slice(0, 400), t = tasks.find((x) => x.id === l.taskId);
    if (await io.edit("leads", lead0, { ...l, note: [l.note, `\u201c${w}\u201d`].filter(Boolean).join(" ").slice(0, 900), next: here.day, log: [...(l.log || []), { date: here.day, who: boss, what: "Wrote again on WhatsApp" }] }) && t) await io.edit("tasks", t, { ...t.data, state: "now", due: "Today", log: [...(t.data.log || []), { date: mdOf(here.day), time: clockOf(here.min), who: "system", text: "Wrote again on WhatsApp" }] });
    r.lead = null;
  }
  const made = makeRows(r, { mates, boss, jobs, now: here, key: k0, at: new Date(now), from: { name, key, phone: phoneShown(c.phone) }, msgs: msgs.map((m) => ({ id: m.id, words: words(m.data.wa), media: withFiles(m.data.wa) ? [...filesOf(m.data.wa), ...m.files].filter((f) => isPic(f.type) || isVid(f.type)).map((f) => `${m.id}.${f.i}`).concat(filesOf(m.data.wa).length || m.files.length ? [] : (m.data.wa.media || []).flatMap((x: any, i: number) => (/image|video/.test(String(x?.type || "")) ? [`${m.id}.${i}`] : []))) : [] })), had: tasks.map((x) => ({ id: x.id, title: x.data.title, jobId: x.data.jobId })), told: whose, only, client: client ? { id: client[0] } : undefined });
  const by = new Map<string, { id: string; data: any }[]>();
  made.rows.forEach((x) => by.set(x.collection, [...(by.get(x.collection) || []), { id: x.id, data: x.data }]));
  for (const [collection, rows] of by) await io.add(collection, rows);
  const tell = r.tell.map((x) => { const j = D.jobs[x.job], man = x.to === "installer" ? D.team.find((m) => m.key === j.crew) : undefined, gc = x.to === "gc" ? j.contacts?.find((k) => /\bgc\b|general contractor|contractor|super/i.test(k.role || "")) : undefined; return x.to === "installer" ? man && ten(man.phone) !== c.phone ? { to: man.key, name: [man.first, man.last].filter(Boolean).join(" "), phone: man.phone, text: x.text } : null : ten(gc?.phone) === c.phone && gc ? null : { to: "gc", name: gc?.name || `The GC at ${j.name}`, phone: gc?.phone, text: x.text }; }).filter((x): x is NonNullable<typeof x> => !!x);
  await finish(made.of, (i) => r.todos.find((t) => t.n === i && t.job)?.job || "", tell);
  if (made.hears.length) await io.add("notices", made.hears);
  /* 9. what they say is done, or the office answered */
  const how = key ? `${first} said so on WhatsApp` : c.ours.length || lines.some((l) => !l.n) ? "answered on WhatsApp" : `${first} said so on WhatsApp`;
  for (const id of r.done.filter((x) => canClose.has(x))) { const t = tasks.find((x) => x.id === id); if (t && (await io.edit("tasks", t, closed(t.data, how, here)))) { out.closed++; if (t.data.jobId) made.hist.push({ jobId: t.data.jobId, line: { date: mdOf(here.day), who: "system", kind: "system", title: `Done \u00b7 ${t.data.title}`, detail: how } }); } }
  await looked();
  for (const h of made.hist) await io.note(h.jobId, h.line).catch(() => undefined);
  out.made += made.rows.length;
}

/* ---------------- the real ones ---------------- */
/* (the walk-through's way, Dec 29: "It didn't catch as accurate") the newest quick models first, thinking a little; one the gateway doesn't have is
   passed over from then on; none of them: the usual one */
const MODELS = ["google/gemini-3.8-flash", "google/gemini-3.7-flash", "google/gemini-3.5-flash"], USUAL = "google/gemini-2.5-flash", GONE = new Set<string>();
const GATEWAY = process.env["LOVABLE_AI_GATEWAY_URL"] || "https://ai.gateway.lovable.dev/v1/chat/completions";
async function real(): Promise<TodoIo> {
  const [{ sortIo }, { waIo, keepOne }, { supabaseAdmin }, { records }] = await Promise.all([import("./wasort.server"), import("./wamedia.server"), import("@/integrations/supabase/client.server"), import("./remind.server")]);
  const [sort, io] = await Promise.all([sortIo(), waIo()]), key = process.env["LOVABLE_API_KEY"] || "", db = supabaseAdmin as any;
  return {
    can: !!key, notice: io.notice, save: io.save, add: io.add, note: io.note, get: io.get, recent: (d) => io.recent(d), rules: sort.rules, hear: sort.hear,
    records: (cs) => records(cs) as Promise<Rec[]>,
    async keep(id, i) { const k = await keepOne(id, i); return k.ok ? k.file : null; },
    async edit(collection, row, data) { const { data: did, error } = await db.from("tileos_records").update({ data, client_id: "whatsapp-in", updated_at: new Date().toISOString() }).eq("collection", collection).eq("id", row.id).eq("updated_at", row.updated_at).select("id"); return !error && !!did?.length; },
    async ask(prompt) {
      const end = Date.now() + 18_000, call = (b: Record<string, unknown>) => fetch(GATEWAY, { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ ...b, messages: [{ role: "user", content: prompt }] }), signal: AbortSignal.timeout(Math.max(1000, end - Date.now())) });
      let r: Response | null = null;
      for (const model of MODELS.filter((m) => !GONE.has(m))) { r = await call({ model, reasoning_effort: "low" }); if (![400, 404, 422].includes(r.status)) break; GONE.add(model); r = null; }
      if (!r) r = await call({ model: USUAL });
      if (!r.ok) { console.error("whatsapp: the AI said", r.status); return null; }
      const j: any = await r.json().catch(() => null);
      return String(j?.choices?.[0]?.message?.content || "") || null;
    },
  };
}
