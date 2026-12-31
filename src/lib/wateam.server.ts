/* (Dec 30) What's written on a job, to our own people's WhatsApp (lib/wateam says who and what), every minute, before the phones are told.
 * From the office's number, the job and whose it is on top. He wrote to it in the last day: right away. Else WhatsApp doesn't let us write
 * first with our own words: the approved "we have a message about …" goes, and ours the moment he answers. It can't go at all: his phone
 * rings for it the usual way. Each goes once. Nobody switched on: nothing is even read. Tested without a database (checks/unit) */
import { chatWords, type ChatRow } from "./chatdue";
import { headLine } from "./chatpage";
import { rowOfWa, seeWhat, teamDue, type TeamFacts, type TeamSend } from "./wateam";
import { byHand } from "./wahand";

type Wa = { from?: string; at?: string; echo?: boolean; by?: string; waiting?: boolean };
type Row = { id: string; data: { jobId?: string; wa?: Wa } };
type Sent = { ok: true; id: string; from?: string } | { ok: false; why: string; window?: boolean };
export type TeamIo = {
  /** who is switched on (Settings, WhatsApp). WhatsApp goes by hand (lib/wahand): nobody, and their phones ring the usual way */ on(): Promise<string[]>;
  facts(on: string[], now: number): Promise<TeamFacts | undefined>;
  /** true the first time only */ once(tag: string): Promise<boolean>;
  forget(tag: string): Promise<void>;
  /** everything lately with this number, the newest first */ talk(phone: string): Promise<Row[]>;
  send(phone: string, text: string): Promise<Sent>;
  /** the approved "please answer" */ knock(phone: string, first: string, job: string): Promise<{ sent: Sent; words: string }>;
  keep(o: { id: string; phone: string; body: string; who?: string; by?: string; at?: string; sent?: Sent; jobId?: string; more?: Record<string, unknown> }): Promise<void>;
  /** goes when he answers */ queue(phone: string, item: { id: string; text: string; name?: string; by?: string; jobId?: string; more?: Record<string, unknown> }): Promise<void>;
  /** something of ours waits for his answer already */ waits(phone: string): Promise<boolean>;
  /** the page with its video, photos or paper */ link(jobId: string, id: string): string | null;
};
const DAY = 24 * 3600_000;

export async function waTeamNow(given?: TeamIo, now = Date.now()): Promise<{ sent: number }> {
  const io = given || (await real()), on = await io.on();
  if (!on.length) return { sent: 0 };
  const f = await io.facts(on, now);
  if (!f) return { sent: 0 };
  let sent = 0;
  for (const s of teamDue(f)) {
    /* (the same mark a phone's alert leaves: it's told once, one way or the other) */
    const tag = `chat:${s.row.id}:${s.to}`;
    if (!(await io.once(tag))) continue;
    const ok = await toHim(io, s, f, now).catch((e) => { console.error("whatsapp: to our own", e); return false; });
    /* (it can't go: his phone rings instead, and it's tried once more. A number WhatsApp has locked isn't tried all day) */
    if (ok) { sent++; await io.once(`n:${s.to}:${s.row.id}`); } else if (await io.once(`wax:${s.row.id}:${s.to}`)) await io.forget(tag);
  }
  return { sent };
}
async function toHim(io: TeamIo, s: TeamSend, f: TeamFacts, now: number): Promise<boolean> {
  const d = s.row.data, jobId = d.jobId!, job = f.job(jobId)?.name || "a job", from = f.nameOf(String(d.who || "")) || "The office", see = seeWhat(d), link = see ? io.link(jobId, s.row.id) : null;
  const words = String(d.text || "").trim() || chatWords(d), body = link ? `${words}\n\n${see}: ${link}` : words, talk = await io.talk(s.phone);
  const last = talk.find((r) => r.data.wa?.echo && !r.data.wa.waiting), text = headLine({ job, from, by: d.who, jobId }, last && { by: last.data.wa!.by, jobId: last.data.jobId, at: last.data.wa!.at }, now) + body;
  const id = `wa.t.${s.row.id}.${s.phone}`, more = { team: s.to, msg: s.row.id }, line = { id, phone: s.phone, body, who: from, by: d.who, jobId };
  if (talk.some((r) => !r.data.wa?.echo && now - Date.parse(r.data.wa?.at || "") < DAY - 600_000)) {
    const r = await io.send(s.phone, text);
    if (r.ok) { await io.keep({ ...line, sent: r, more }); return true; }
    if (!r.window) return false;
  }
  /* more than a day since he wrote: one "please answer", however many are waiting */
  if (!(await io.waits(s.phone))) {
    const k = await io.knock(s.phone, f.nameOf(s.to) || "there", job);
    if (!k.sent.ok) return false;
    await io.keep({ ...line, id: `wa.k.${s.row.id}.${s.phone}`, body: k.words, sent: k.sent, more: { ...more, form: "reply" } });
  }
  /* (as long as it can wait with its first line on: whose it is may not be clear by then) */
  await io.queue(s.phone, { id, text: headLine({ job, from }) + body, name: from, by: d.who, jobId, more });
  await io.keep({ ...line, more: { ...more, waiting: true } });
  return true;
}

/* ---------------- the real ones ---------------- */
async function real(): Promise<TeamIo> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as any, T = "tileos_records", PAGE = "https://cobblestone.lovable.app/v/";
  const [{ rulesNow, recentRecords, records }, wa, tel, forms, { chatToken }] = await Promise.all([import("./remind.server"), import("./whatsapp.server"), import("./telnyx.server"), import("./waforms"), import("./chat.server")]);
  const ten = (p?: string) => String(p || "").replace(/\D/g, "").slice(-10);
  return {
    async on() { const r: any = await rulesNow().catch(() => ({})); return byHand(r) ? [] : Object.keys(r.waTeam || {}).filter((k) => r.waTeam[k]); },
    async facts(on, now) {
      const [chat, notices] = await Promise.all([recentRecords("chat", 30), recentRecords("notices", 30)]), mine = notices.filter((r) => r.data?.wa && r.data.jobId);
      if (!chat.length && !mine.length) return undefined;
      const rows = await records(["jobs", "team"]), team = rows.filter((r) => r.collection === "team" && r.data?.status !== "off").map((r) => ({ ...r.data, key: String(r.data?.key || r.id) })), jobs = new Map(rows.filter((r) => r.collection === "jobs").map((r) => [r.id, r.data]));
      const ours = team.filter((m) => !["crew", "client"].includes(m.role || "")), phones = (m: any) => [m.phone, ...(m.more || []).filter((x: any) => x.kind === "phone").map((x: any) => x.value)].map(ten).filter((p) => p.length === 10);
      const whose = (p?: string) => ours.find((m) => phones(m).includes(ten(p)))?.key;
      const fresh: ChatRow[] = [...(chat as ChatRow[]), ...mine.flatMap((r) => { const k = whose(r.data.wa.from), x = k ? rowOfWa({ ...r.data, id: r.id }, k) : null; return x ? [x] : []; })];
      const ids = Array.from(new Set(fresh.filter((r) => !r.data.to?.length && !r.data.deleted).map((r) => String(r.data.jobId || "")))).filter(Boolean);
      if (!ids.length) return undefined;
      const [{ data: all }, { data: said }, { data: seen }] = await Promise.all([
        db.from(T).select("data").eq("collection", "chat").in("data->>jobId", ids).order("updated_at", { ascending: false }).limit(400),
        db.from(T).select("job:data->>jobId,from:data->wa->>from,echo:data->wa->>echo,at:data->wa->>at").eq("collection", "notices").like("id", "wa.%").in("data->>jobId", ids).order("updated_at", { ascending: false }).limit(400),
        db.from(T).select("id,updated_at").eq("collection", "seen").gte("updated_at", new Date(now - 3600_000).toISOString()).limit(1000),
      ]);
      const wrote = new Map<string, Set<string>>(), since = new Map<string, number>();
      const add = (j?: string, k?: string, when?: string) => { if (!j || !k) return; (wrote.get(j) || wrote.set(j, new Set()).get(j)!).add(k); const t = Date.parse(when || "") || 0, x = `${j}|${k}`; since.set(x, Math.min(since.get(x) ?? Infinity, t)); };
      ((all || []) as ChatRow[]).forEach((r) => add(r.data?.jobId, r.data?.who, r.data?.at));
      ((said || []) as { job?: string; from?: string; echo?: string; at?: string }[]).forEach((r) => { if (r.echo !== "true") add(r.job, whose(r.from), r.at); });
      return {
        now, fresh, wrote, since, opened: new Map(((seen || []) as { id: string; updated_at: string }[]).map((r) => [r.id, Date.parse(r.updated_at)])),
        job: (id) => jobs.get(id) as { name?: string; pm?: string; site?: string } | undefined, nameOf: (k) => String(team.find((m) => m.key === k)?.first || "").trim(),
        on: ours.filter((m) => on.includes(m.key)).flatMap((m) => { const phone = phones(m)[0]; return phone ? [{ key: m.key, phone }] : []; }),
      };
    },
    async once(tag) { const { error } = await db.from("tileos_push_sent").insert({ tag }); return !error; },
    async forget(tag) { await db.from("tileos_push_sent").delete().eq("tag", tag); },
    async talk(phone) {
      const { data } = await db.from(T).select("id,data").eq("collection", "notices").like("id", "wa.%").like("data->wa->>from", `%${phone}`).order("updated_at", { ascending: false }).limit(60);
      return ((data || []) as Row[]).filter((r) => r.data?.wa).sort((a, b) => (Date.parse(b.data.wa!.at || "") || 0) - (Date.parse(a.data.wa!.at || "") || 0));
    },
    send: (phone, text) => tel.sendWhatsApp(phone, text),
    async knock(phone, first, job) { const p = [first, job]; return { sent: await tel.sendForm(phone, "reply", p), words: forms.formWords(forms.formOf("reply")!, p) }; },
    keep: (o) => wa.keepOurs(o),
    queue: (phone, item) => wa.queueAfterReply(phone, item),
    async waits(phone) { const { data } = await db.from(T).select("data").eq("collection", "waQueue").eq("id", phone).maybeSingle(); return !!(data as any)?.data?.items?.length; },
    /* (a WhatsApp's own id has a dot in it, and a page's address is cut at the dots) */
    link: (jobId, id) => { const t = chatToken(jobId, id.replace(/^wa\./, "wa-")); return t ? PAGE + t : null; },
  };
}
