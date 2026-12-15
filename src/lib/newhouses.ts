/* (Dec 14) New houses being built near where we work — the state's permit list, each lot found on the state's parcel
 * map (see njhouses.ts). The server asks (the browser can't: neither list allows it), anyone signed in may; public data,
 * no key. Read only */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { permitsUrl, housesOf, lotsWhere, blocksWhere, placeLots, placeBlocks, PARCELS, type NjHouse } from "@/lib/njhouses";

/** the parcel map: one question, its answer's lots (an answer that's an error says so) */
async function parcels(where: string, fields: string): Promise<{ attributes?: Record<string, unknown>; geometry?: unknown }[]> {
  const r = await fetch(PARCELS, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ where, outFields: fields, returnGeometry: "true", outSR: "4326", geometryPrecision: "6", maxAllowableOffset: "0.00002", resultRecordCount: "2000", f: "json" }).toString(),
  });
  if (!r.ok) throw new Error(`parcels ${r.status}`);
  const j: any = await r.json();
  if (j?.error) throw new Error(`parcels ${j.error.code || ""} ${String(j.error.message || "").slice(0, 160)}`);
  return Array.isArray(j?.features) ? j.features : [];
}

export const njNewHouses = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { towns: string[]; since?: string }) => ({
    towns: (Array.isArray(d?.towns) ? d.towns : []).map((t) => String(t || "").slice(0, 60)).filter(Boolean).slice(0, 12),
    since: /^\d{4}-\d{2}-\d{2}$/.test(String(d?.since || "")) ? String(d.since) : "",
  }))
  .handler(async ({ data }): Promise<{ ok: true; houses: NjHouse[]; found: number; missed?: string } | { ok: false; why: "state" | "error"; detail?: string }> => {
    if (!data.towns.length) return { ok: true, houses: [], found: 0 };
    const since = data.since || new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
    try {
      const r = await fetch(permitsUrl(data.towns, since), { headers: { Accept: "application/json" } });
      if (!r.ok) return { ok: false, why: "state", detail: `${r.status} ${(await r.text()).slice(0, 240)}` };
      const all = housesOf(await r.json());
      /* the newest 900 (a year in a busy town): each found on the parcel map, 80 lots a question, three at a time */
      const houses = all.slice(0, 900);
      const jobs: (() => Promise<void>)[] = [];
      /* one question the parcel map didn't answer: the rest still come (those lots without a spot) — said why */
      let missed = "";
      const tryIt = async (f: () => Promise<void>) => { try { await f(); } catch (e: any) { missed ||= String(e?.message || e).slice(0, 200); } };
      const byMun = new Map<string, NjHouse[]>();
      houses.forEach((h) => byMun.set(h.mun, [...(byMun.get(h.mun) || []), h]));
      byMun.forEach((list, mun) => {
        for (let i = 0; i < list.length; i += 80) {
          const part = list.slice(i, i + 80);
          jobs.push(() => tryIt(async () => placeLots(part, await parcels(lotsWhere(mun, part), "PCL_MUN,PCLBLOCK,PCLLOT,PROP_LOC"))));
        }
      });
      let next = 0;
      await Promise.all(Array.from({ length: 3 }, async () => { while (next < jobs.length) await jobs[next++](); }));
      /* a lot too new for the map: the middle of its block (20 blocks a town at most — few questions in all) */
      const missing = new Map<string, Set<string>>();
      houses.filter((h) => !h.pt).forEach((h) => missing.set(h.mun, (missing.get(h.mun) || new Set()).add(h.block)));
      for (const [mun, blocks] of missing) {
        const list = [...blocks].slice(0, 20);
        for (let i = 0; i < list.length; i += 10) await tryIt(async () => placeBlocks(houses, await parcels(blocksWhere(mun, list.slice(i, i + 10)), "PCL_MUN,PCLBLOCK,PCLLOT")));
      }
      return { ok: true, houses, found: all.length, ...(missed ? { missed } : {}) };
    } catch (e: any) {
      return { ok: false, why: "error", detail: String(e?.message || e).slice(0, 240) };
    }
  });
