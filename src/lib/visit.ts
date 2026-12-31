/* (Dec 9) The link to a site visit's page (lib/visit.server): made on the server — only someone on the team can ask for
 * one. With it, the visit as it's sent (kept for the page). The page itself needs no sign-in: the link is the key */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { cleanVisit, type VisitSnap } from "./visittypes";

/** (Dec 29) the link to a day: every job on it. Only the team can make one; the page needs no sign-in */
export const dayLinkFor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { day: string; jobs: string[]; from: string; /** (Dec 30) only its address, for a button that opens his WhatsApp right away */ look?: boolean }) => {
    const day = String(d?.day || ""), jobs = (Array.isArray(d?.jobs) ? d.jobs : []).map(String).filter((x) => /^[\w-]{1,60}$/.test(x)).slice(0, 80);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !jobs.length) throw new Error("Bad day");
    return { day, jobs, from: String(d?.from || "").replace(/\s+/g, " ").trim().slice(0, 40) || "the office", look: d?.look === true };
  })
  .handler(async ({ data, context }): Promise<{ ok: true; token: string } | { ok: false }> => {
    const { data: roles } = await (context.supabase as any).from("user_roles").select("role").eq("user_id", context.userId);
    if (!roles?.length || roles.every((r: any) => ["installer", "viewer"].includes(r.role))) return { ok: false };
    const { dayToken, saveDay } = await import("./visit.server");
    const token = dayToken(data.day);
    if (!token) return { ok: false };
    if (data.look) return { ok: true, token };
    try { await saveDay(data.day, data.jobs, data.from); } catch (e) { console.error("day not kept", e); return { ok: false }; }
    return { ok: true, token };
  });

export const visitLinkFor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { jobId: string; day: string; snap: VisitSnap }) => {
    const jobId = String(d?.jobId || "");
    const day = String(d?.day || "");
    if (!/^[\w-]{1,60}$/.test(jobId) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("Bad visit");
    const snap = cleanVisit(d?.snap);
    if (!snap) throw new Error("An empty visit");
    return { jobId, day, snap };
  })
  .handler(async ({ data, context }): Promise<{ ok: true; token: string } | { ok: false; why: "denied" | "nokey" | "notkept" }> => {
    /* only the team: someone the admin let in has a role */
    const { data: roles } = await (context.supabase as any).from("user_roles").select("role").eq("user_id", context.userId);
    if (!roles?.length) return { ok: false, why: "denied" };
    const { visitToken, saveVisit } = await import("./visit.server");
    const token = visitToken(data.jobId, data.day);
    if (!token) return { ok: false, why: "nokey" };
    try { await saveVisit(data.jobId, data.day, data.snap); } catch (e) { console.error("visit not kept", e); return { ok: false, why: "notkept" }; }
    return { ok: true, token };
  });
