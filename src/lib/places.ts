/* (Dec 8) Addresses from Google Maps: as an address is typed, Google's suggestions for it — pick one, and it's the
 * real address, the way Google Maps knows it. The server asks Google (Places API), so the key never reaches the
 * browser. Not set up yet (no key): nothing to suggest — the box is a plain box, as before.
 * (Dec 8, evening) And where each job site is, for the day's route (Google finds "1248 Wilkinosn" too; no key: the
 * free map, as before).
 * To turn it on: a Google Maps Platform key with the Places API (New) on, kept as GOOGLE_MAPS_KEY */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ptOfLink, type Pt } from "@/lib/mappin";

export type PlaceHit = { id: string; text: string; main: string; sub: string };
const keyOf = () => (process.env["GOOGLE_MAPS_KEY"] || process.env["GOOGLE_MAPS_API_KEY"] || "").trim();

export const placesSuggest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  /* (Dec 21, 23:05, Jacob: "when I add an address, why doesn't it look for local addresses? It goes to Texas… I'm in
     New Jersey") near where you are (or the company's jobs) first */
  .validator((d: { q: string; near?: { lat: number; lng: number } | null }) => ({
    q: String(d?.q || "").slice(0, 200),
    near: d?.near && Number.isFinite(Number(d.near.lat)) && Number.isFinite(Number(d.near.lng)) ? { lat: Number(d.near.lat), lng: Number(d.near.lng) } : null,
  }))
  .handler(async ({ data }): Promise<{ ok: true; list: PlaceHit[] } | { ok: false; why: "nokey" | "error"; detail?: string }> => {
    const key = keyOf();
    if (!key) return { ok: false, why: "nokey" };
    if (data.q.trim().length < 3) return { ok: true, list: [] };
    try {
      const r = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key },
        body: JSON.stringify({ input: data.q, includedRegionCodes: ["us"], ...(data.near ? { locationBias: { circle: { center: { latitude: data.near.lat, longitude: data.near.lng }, radius: 50000 } }, origin: { latitude: data.near.lat, longitude: data.near.lng } } : {}) }),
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

/** (Dec 8, evening) where an address is on the map — the route's stops, near where you are when that's known */
export const placeLocate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { q: string; near?: { lat: number; lng: number } | null }) => ({
    q: String(d?.q || "").slice(0, 200),
    near: d?.near && Number.isFinite(Number(d.near.lat)) && Number.isFinite(Number(d.near.lng)) ? { lat: Number(d.near.lat), lng: Number(d.near.lng) } : null,
  }))
  .handler(async ({ data }): Promise<{ ok: true; pt: { lat: number; lng: number } | null; address?: string } | { ok: false; why: "nokey" | "error"; detail?: string }> => {
    const key = keyOf();
    if (!key) return { ok: false, why: "nokey" };
    if (data.q.trim().length < 3) return { ok: true, pt: null };
    try {
      const body: Record<string, unknown> = { textQuery: data.q, regionCode: "us" };
      if (data.near) body.locationBias = { circle: { center: { latitude: data.near.lat, longitude: data.near.lng }, radius: 50000 } };
      const r = await fetch("https://places.googleapis.com/v1/places:searchText", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": "places.location,places.formattedAddress" },
        body: JSON.stringify(body),
      });
      if (!r.ok) return { ok: false, why: "error", detail: `${r.status} ${(await r.text()).slice(0, 200)}` };
      const j: any = await r.json();
      const p = j?.places?.[0];
      const lat = Number(p?.location?.latitude);
      const lng = Number(p?.location?.longitude);
      return { ok: true, pt: Number.isFinite(lat) && Number.isFinite(lng) && p?.location ? { lat, lng } : null, address: p?.formattedAddress ? String(p.formattedAddress) : undefined };
    } catch (e: any) {
      return { ok: false, why: "error", detail: String(e?.message || e).slice(0, 200) };
    }
  });

/** (Dec 14) where many addresses are, in one go (the Reports map: every job and estimate) — six asked at a time, the
 *  same way as one. null: Google doesn't know it */
export const placeLocateMany = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { list: string[]; near?: { lat: number; lng: number } | null; box?: { s: number; w: number; n: number; e: number } | null }) => {
    const b = d?.box;
    const ok = (v: unknown) => Number.isFinite(Number(v));
    return {
      list: (Array.isArray(d?.list) ? d.list : []).slice(0, 60).map((q) => String(q || "").slice(0, 200)),
      near: d?.near && ok(d.near.lat) && ok(d.near.lng) ? { lat: Number(d.near.lat), lng: Number(d.near.lng) } : null,
      /* (Dec 15) only inside this box (where we work): an address that isn't there comes back as not found, never a
         place with the same name in another state */
      box: b && ok(b.s) && ok(b.w) && ok(b.n) && ok(b.e) && Number(b.s) < Number(b.n) && Number(b.w) < Number(b.e) ? { s: Number(b.s), w: Number(b.w), n: Number(b.n), e: Number(b.e) } : null,
    };
  })
  .handler(async ({ data }): Promise<{ ok: true; pts: ({ lat: number; lng: number } | null)[] } | { ok: false; why: "nokey" | "error"; detail?: string }> => {
    const key = keyOf();
    if (!key) return { ok: false, why: "nokey" };
    const one = async (q: string): Promise<{ lat: number; lng: number } | null> => {
      if (q.trim().length < 3) return null;
      const body: Record<string, unknown> = { textQuery: q, regionCode: "us" };
      if (data.box) body.locationRestriction = { rectangle: { low: { latitude: data.box.s, longitude: data.box.w }, high: { latitude: data.box.n, longitude: data.box.e } } };
      else if (data.near) body.locationBias = { circle: { center: { latitude: data.near.lat, longitude: data.near.lng }, radius: 50000 } };
      const r = await fetch("https://places.googleapis.com/v1/places:searchText", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": "places.location" },
        body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
      const j: any = await r.json();
      const lat = Number(j?.places?.[0]?.location?.latitude);
      const lng = Number(j?.places?.[0]?.location?.longitude);
      return Number.isFinite(lat) && Number.isFinite(lng) && j?.places?.[0]?.location ? { lat, lng } : null;
    };
    try {
      const pts: ({ lat: number; lng: number } | null)[] = new Array(data.list.length).fill(null);
      let next = 0;
      await Promise.all(Array.from({ length: Math.min(6, data.list.length) }, async () => {
        while (next < data.list.length) { const i = next++; pts[i] = await one(data.list[i]); }
      }));
      return { ok: true, pts };
    } catch (e: any) {
      return { ok: false, why: "error", detail: String(e?.message || e).slice(0, 200) };
    }
  });

/** (Dec 9, 22:47) a Google Maps link with no spot in it (a short link, maps.app.goo.gl/…): followed to where it goes —
 *  Google's own addresses only — and the spot read from there. A place's name in it ("…/maps/place/Maple+Ridge/…") is
 *  found with the Places API when the link has no spot at all */
const isGoogle = (u: URL) => /^(?:[a-z0-9-]+\.)*google\.[a-z.]+$|^maps\.app\.goo\.gl$|^goo\.gl$|^g\.co$/i.test(u.hostname);
export const placePin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { url: string }) => ({ url: String(d?.url || "").trim().slice(0, 800) }))
  .handler(async ({ data }): Promise<{ ok: true; pt: Pt } | { ok: false; why: "bad" | "notfound" | "error"; detail?: string }> => {
    let u: URL;
    try { u = new URL(/^https?:\/\//i.test(data.url) ? data.url : `https://${data.url}`); } catch { return { ok: false, why: "bad" }; }
    if (!/^https?:$/.test(u.protocol) || !isGoogle(u)) return { ok: false, why: "bad" };
    try {
      let at = u.toString();
      for (let i = 0; i < 6; i++) {
        const pt = ptOfLink(at);
        if (pt) return { ok: true, pt };
        const r = await fetch(at, { redirect: "manual", headers: { "User-Agent": "Mozilla/5.0 (compatible; TileOS)", "Accept-Language": "en-US" } });
        const next = r.headers.get("location");
        if (next) {
          const nu = new URL(next, at);
          if (!isGoogle(nu)) break;
          at = nu.toString();
          continue;
        }
        /* a page that sends you on with its own words: the map's address in it */
        if (r.ok) {
          const html = (await r.text()).slice(0, 300_000);
          const pt2 = ptOfLink(html.replace(/\\u003d/g, "=").replace(/\\u0026/g, "&"));
          if (pt2) return { ok: true, pt: pt2 };
          const canon = /https:\/\/www\.google\.[a-z.]+\/maps\/[^"'\s<>]+/i.exec(html)?.[0];
          if (canon && canon !== at) { at = canon; continue; }
        }
        break;
      }
      const pt = ptOfLink(at);
      if (pt) return { ok: true, pt };
      /* no spot in it: a place's name, found with the Places API */
      const key = keyOf();
      let name = "";
      try { const fu = new URL(at); name = /\/maps\/place\/([^/@?]+)/.exec(fu.pathname)?.[1] || fu.searchParams.get("q") || fu.searchParams.get("query") || ""; } catch { /* none */ }
      name = decodeURIComponent(name.replace(/\+/g, " ")).trim();
      if (name && key) {
        const r = await fetch("https://places.googleapis.com/v1/places:searchText", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": "places.location" },
          body: JSON.stringify({ textQuery: name, regionCode: "us" }),
        });
        if (r.ok) {
          const j: any = await r.json();
          const lat = Number(j?.places?.[0]?.location?.latitude), lng = Number(j?.places?.[0]?.location?.longitude);
          if (Number.isFinite(lat) && Number.isFinite(lng)) return { ok: true, pt: { lat, lng } };
        }
      }
      return { ok: false, why: "notfound" };
    } catch (e: any) {
      return { ok: false, why: "error", detail: String(e?.message || e).slice(0, 200) };
    }
  });
