/* (Dec 29, 16:34, Jacob: "what's going to be our source of truth to communicate?") Which job's chat a WhatsApp goes in, the moment it
 * comes (and every minute, for one whose job only shows a little later): theirs, and ours written on the office's phone. The job it
 * names, the only one they're on, or the one that was being talked about (lib/wajob). Someone on more than one job who doesn't say
 * which: he's asked on WhatsApp, with the jobs to tap. Not for an "ok" or a thank-you, and not twice in an hour. Tested without a
 * database (checks/unit). */
import { SMALL, guessTalk, withFiles, type WaData, type WaMsg } from "./wajob";
import type { Io } from "./wamedia.server";

export type PlaceIo = Pick<Io, "notice" | "recent" | "save" | "records" | "asks" | "ask" | "once" | "name">;
const last10 = (p?: string) => String(p || "").replace(/\D/g, "").slice(-10);
const wordsOf = (wa: any) => String(wa?.heard || wa?.body || "").trim();
const HOUR = 3600_000;

export async function waPlaceNow(given?: PlaceIo, now = Date.now(), /** only this number's: he just wrote */ phone?: string): Promise<{ placed: number; asked: number }> {
  const io = given || (await (await import("./wamedia.server")).waIo());
  const rows = (await io.recent(3)).filter((r) => r.data?.wa && !r.data.wa.waiting && (!phone || last10(r.data.wa.from) === phone));
  const at = (r: { data: any; updated_at: string }) => Date.parse(r.data.wa.at || r.updated_at);
  const open = rows.filter((r) => !r.data.jobId && r.data.wa.filed !== "none" && !r.data.wa.ask && !r.data.wa.pick && now - at(r) < 48 * HOUR).sort((a, b) => at(a) - at(b));
  if (!open.length) return { placed: 0, asked: 0 };
  const recs = await io.records(["jobs", "clients", "team", "crewDays"]), pick = (c: string) => recs.filter((r) => r.collection === c);
  const D: WaData = { jobs: Object.fromEntries(pick("jobs").map((r) => [r.id, { ...r.data, id: r.id }])), clients: Object.fromEntries(pick("clients").map((r) => [r.id, r.data])), team: pick("team").map((r) => ({ ...r.data, key: r.data?.key || r.id })), crewDays: Object.fromEntries(pick("crewDays").map((r) => [r.id, r.data])) };
  /* (our question and what they tapped aren't talk about a job) */
  const all = rows.filter((r) => !r.data.wa.ask).map((r) => ({ id: r.id, jobId: r.data.jobId, wa: r.data.wa })) as WaMsg[];
  let placed = 0, asked = 0;
  const lost = new Map<string, { row: (typeof open)[number]; among: string[] }[]>();
  for (const row of open) {
    const who = last10(row.data.wa.from), me = all.find((m) => m.id === row.id)!;
    const his = all.filter((m) => last10(m.wa.from) === who), re = me.wa.re;
    /* (Dec 30) he swiped one of ours, and nobody told us what WhatsApp calls it: the last few are asked */
    if (re && io.name && !his.some((m) => m.wa.sid === re || m.wa.fid === re)) for (const m of his.filter((x) => x.wa.echo && x.wa.sid && !x.wa.fid && x.jobId).sort((a, b) => Date.parse(b.wa.at || "") - Date.parse(a.wa.at || "")).slice(0, 6)) { m.wa.fid = (await io.name(m.wa.sid!).catch(() => "")) || undefined; if (m.wa.fid === re) break; }
    const g = guessTalk(D, me, his);
    if (!g.job) { if (!row.data.wa.echo) lost.set(who, [...(lost.get(who) || []), { row, among: g.among }]); continue; }
    for (let n = 0; n < 3; n++) {
      const cur = n ? await io.notice(row.id) : row;
      if (!cur?.data?.wa || cur.data.jobId) break;
      if (await io.save(cur, { ...cur.data, jobId: g.job, wa: { ...cur.data.wa, how: g.how } })) { me.jobId = g.job; me.wa.how = g.how; placed++; break; }
    }
  }
  /* nobody can tell: he's asked, once for everything he just wrote. A photo or a video in it: that question does it (wamedia.server) */
  if (!phone && lost.size && (await io.asks())) for (const [who, l] of lost) {
    const his = rows.filter((r) => last10(r.data.wa.from) === who), quiet = now - Math.max(...his.filter((r) => !r.data.wa.echo).map(at));
    if (quiet < 90_000 || quiet > 45 * 60_000 || his.some((r) => r.data.wa.ask && now - at(r) < HOUR)) continue;
    const group = l.filter((x) => now - at(x.row) < HOUR && !x.row.data.wa.asked);
    if (!group.some((x) => wordsOf(x.row.data.wa) && !SMALL.test(wordsOf(x.row.data.wa))) || group.some((x) => withFiles(x.row.data.wa))) continue;
    const about = group[group.length - 1], among = Array.from(new Set([...about.among, ...group.flatMap((x) => x.among)])).filter((id) => D.jobs[id]).slice(0, 10);
    if (among.length < 2 || !(await io.once(`waask:${about.row.id}`))) continue;
    if (!(await io.ask(who, "Which job is this about?", among.map((id) => ({ id: `wf:${about.row.id}:${id}`, title: D.jobs[id].name, sub: D.jobs[id].address }))))) continue;
    asked++;
    for (const x of group) for (let n = 0; n < 3; n++) {
      const cur = await io.notice(x.row.id);
      if (!cur?.data?.wa || (await io.save(cur, { ...cur.data, wa: { ...cur.data.wa, asked: about.row.id } }))) break;
    }
  }
  return { placed, asked };
}
