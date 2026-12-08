/* (Dec 8) Addresses from Google Maps: as an address is typed, Google's suggestions for it — pick one, and it's the
 * real address, the way Google Maps knows it. The server asks Google (Places API), so the key never reaches the
 * browser. Not set up yet (no key): nothing to suggest — the box is a plain box, as before.
 * To turn it on: a Google Maps Platform key with the Places API (New) on, kept as GOOGLE_MAPS_KEY */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type PlaceHit = { id: string; text: string; main: string; sub: string };
const keyOf = () => (process.env["GOOGLE_MAPS_KEY"] || process.env["GOOGLE_MAPS_API_KEY"] || "").trim();

export const placesSuggest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { q: string }) => ({ q: String(d?.q || "").slice(0, 200) }))
  .handler(async ({ data }): Promise<{ ok: true; list: PlaceHit[] } | { ok: false; why: "nokey" | "error"; detail?: string }> => {
    const key = keyOf();
    if (!key) return { ok: false, why: "nokey" };
    if (data.q.trim().length < 3) return { ok: true, list: [] };
    try {
      const r = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key },
        body: JSON.stringify({ input: data.q, includedRegionCodes: ["us"] }),
      });
      if (!r.ok) return { ok: false, why: "error", detail: `${r.status} ${(await r.text()).slice(0, 200)}` };
      const j: any = await r.json();
      const list: PlaceHit[] = (j?.suggestions || [])
        .map((x: any) => x?.placePrediction)
        .filter(Boolean)
        .slice(0, 5)
        .map((p: any) => ({ id: String(p.placeId || ""), text: String(p.text?.text || ""), main: String(p.structuredFormat?.mainText?.text || p.text?.text || ""), sub: String(p.structuredFormat?.secondaryText?.text || "") }))
        .filter((p: PlaceHit) => p.text);
      return { ok: true, list };
    } catch (e: any) {
      return { ok: false, why: "error", detail: String(e?.message || e).slice(0, 200) };
    }
  });
