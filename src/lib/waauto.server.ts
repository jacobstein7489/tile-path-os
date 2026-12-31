/* (Dec 24, Jacob: "let's continue about WhatsApp") WhatsApp's automatic messages — each one off till it's turned on in
 * Settings → Connections → WhatsApp, and only once Meta approved it (lib/waforms). From the office's number, to the
 * people in the field (the crews, the site manager) who have a phone on the team:
 *   - the night before: each crew on the crew list for the next work day, where they are (from 6:30 PM, once the list
 *     is sent; till 9 PM)
 *   - photos: each crew on today's crew list, at 3:30 PM (till 6 PM)
 *   - a reminder before: a measure, a walkthrough, a meeting set for a time today — an hour before (a visit) or 15
 *     minutes before (anything else), the way the phone reminders go
 *   - did it happen: when its time is over and it isn't marked done (till the end of the work day)
 * Every minute /api/remind asks; each one goes once (kept like the phone reminders, as "wa:…" — kept first, so two
 * checks at once never send it twice; it didn't go and might in a minute: tried again then). */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { localAt, dueDay, minOf, records, rulesNow } from "./remind.server";
import { apptOfEvent, apptOfTask, type Appt } from "@/tileos/lib/appts";
import type { WaAuto } from "./waforms";
import { waDue, type Person } from "./wadue";
import { byHand, formsOff } from "./wahand";

const db = () => supabaseAdmin as any;

export async function waAutoNow(tz = "America/New_York"): Promise<{ sent: number; due: number; why?: string }> {
  if (!process.env["TELNYX_API_KEY"]) return { sent: 0, due: 0 };
  const rules = (await rulesNow().catch(() => ({}))) as { wa?: WaAuto; waSoft?: boolean; waForms?: boolean };
  /* (Dec 30) WhatsApp goes by hand: nothing by itself. (Dec 31) And every one of these is a first message */
  if (byHand(rules) || formsOff(rules)) return { sent: 0, due: 0 };
  const on = rules.wa || {};
  if (!on.night && !on.photos && !on.remind && !on.happened) return { sent: 0, due: 0 };
  const now = localAt(tz);
  const rows = await records(["team", "jobs", "crewDays", "events", "tasks"]);
  const people: Person[] = rows.filter((r) => r.collection === "team" && r.data?.status !== "off").map((r) => ({ key: String(r.data?.key || r.id), first: String(r.data?.first || "").trim().split(/\s+/)[0] || "there", phone: String(r.data?.phone || ""), role: String(r.data?.role || "") }));
  const jobs = Object.fromEntries(rows.filter((r) => r.collection === "jobs").map((r) => [r.id, { name: r.data?.name, address: r.data?.address }]));
  const crewDays = Object.fromEntries(rows.filter((r) => r.collection === "crewDays").map((r) => [r.id, r.data]));
  const appts: Appt[] = [
    ...rows.filter((r) => r.collection === "events").map((r) => apptOfEvent(r.data)),
    ...rows.filter((r) => r.collection === "tasks" && r.data?.state === "now").map((r) => { const t = r.data; const day = dueDay(t.due, localAt(tz, new Date(r.updated_at)).day); const time = minOf(t.at); return day && time != null ? apptOfTask(t, day, time) : null; }),
  ].filter((a): a is Appt => !!a);
  const due = waDue(now, on, { people, jobs, crewDays, appts });
  if (!due.length) return { sent: 0, due: 0 };
  const { data: done } = await db().from("tileos_push_sent").select("tag").in("tag", due.map((m) => m.tag));
  const already = new Set(((done || []) as { tag: string }[]).map((x) => x.tag));
  const [{ sendForm }, { keepOurs }, { formOf, formWords }] = await Promise.all([import("./telnyx.server"), import("./whatsapp.server"), import("./waforms")]);
  let sent = 0;
  for (const m of due.filter((x) => !already.has(x.tag))) {
    const { error } = await db().from("tileos_push_sent").insert({ tag: m.tag });
    if (error) continue;
    const r = await sendForm(m.to, m.form, m.params).catch(() => ({ ok: false as const, why: "unreachable" }));
    /* (Dec 29) what went out by itself is in their chat too, like everything else */
    if (r.ok) { sent++; await keepOurs({ id: `wa.auto.${m.tag.replace(/[^\w.-]/g, "-").slice(0, 80)}`, phone: m.to, body: formWords(formOf(m.form)!, m.params), sent: r, more: { form: m.form } }).catch(() => undefined); }
    else await db().from("tileos_push_sent").delete().eq("tag", m.tag).then(() => undefined, () => undefined);
  }
  return { sent, due: due.length };
}
