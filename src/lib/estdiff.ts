/* (Dec 25, 16:56, Jacob: "if anything gets touched or updated, everybody knows and sees it") An estimate was changed: what changed in it, line by line.
 * A line is the same line when it's the same work in the same room; two of the same in a room, in their order. Moved within its room, it didn't
 * change. Plain data in, plain data out */
import { areaParts, isHeading, headParts } from "./estheads";

type Line = { desc?: string; item?: string; qty?: number; rate?: number; amount: number; group?: string };
export type EstMove = { /** which room it's in */ room?: string; what: string; kind: "new" | "gone" | "changed"; /** how much of it × its price: before, and now */ from?: string; to?: string; was: number; now: number };
/** one time it was changed: when, by whom ("system": in QuickBooks itself), its total before and after */
export type EstChange = { at: string; who: string; was: number; now: number; moves: EstMove[] };

const squeeze = (t?: string) => (t || "").replace(/\s+/g, " ").trim(), key = (t?: string) => squeeze(t).toLowerCase(), r2 = (n: number) => Math.round(n * 100) / 100;
const num = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const price = (n: number) => `${n < 0 ? "−" : ""}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: Math.round(n * 100) % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
/** a line's own words: its product, or the first line of what's written */
const named = (l: Line) => squeeze(l.item && !/^[\s\-–—.]+$/.test(l.item) ? l.item.split(":").pop() : (l.desc || "").split("\n")[0]) || "A line";
const shout = (t: string) => (/[A-Z]{3}/.test(t) && t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t);
type Flat = Line & { room: string; k: string };
function flat(lines: Line[]): Flat[] {
  const seen = new Map<string, number>(); let room = "";
  return lines.flatMap((l): Flat[] => {
    if (isHeading({ desc: l.desc, item: l.item, amount: l.amount, rate: l.rate })) { room = squeeze(l.desc).replace(/^[\s\-–—:]+|[\s\-–—:]+$/g, ""); return []; }
    if (!l.amount && !l.qty && !squeeze(l.desc) && !squeeze(l.item)) return [];
    const at = l.group || room, base = `${key(at)}|${key(named(l))}`, n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    return [{ ...l, room: at, k: `${base}|${n}` }];
  });
}
/** how much of it, and its price: "120 SF × $18" */
const much = (l: Line, unit: string) => [l.qty && (l.qty !== 1 || !l.rate) ? `${num(l.qty)}${unit && !/^(LS|EA)$/i.test(unit) ? ` ${unit}` : ""}` : "", l.rate ? price(l.rate) : ""].filter(Boolean).join(" × ");
export function estMoves(was: { lines: Line[] }, now: { lines: Line[] }, unitOf: (item?: string) => string = () => ""): EstMove[] {
  const a = flat(was.lines), b = flat(now.lines), at = new Map(a.map((l) => [l.k, l])), out: EstMove[] = [];
  /* (a discount is the whole estimate's, wherever it's written) */
  const roomOf = (l: Flat) => { const t = l.room && !/\b(?:discount|credit|deposit)\b/i.test(named(l)) ? shout(areaParts(headParts(l.room).name || l.room).name || l.room) : ""; return t ? { room: t } : {}; };
  for (const l of b) {
    const w = at.get(l.k), unit = unitOf(l.item);
    at.delete(l.k);
    if (!w) { out.push({ ...roomOf(l), what: shout(named(l)), kind: "new", to: much(l, unit), was: 0, now: r2(l.amount) }); continue; }
    if (Math.abs(w.amount - l.amount) < 0.005 && (w.qty || 0) === (l.qty || 0) && (w.rate || 0) === (l.rate || 0)) continue;
    out.push({ ...roomOf(l), what: shout(named(l)), kind: "changed", from: much(w, unit), to: much(l, unit), was: r2(w.amount), now: r2(l.amount) });
  }
  /* what isn't on it any more, where it was */
  a.filter((l) => at.has(l.k)).forEach((l) => out.push({ ...roomOf(l), what: shout(named(l)), kind: "gone", from: much(l, unitOf(l.item)), was: r2(l.amount), now: 0 }));
  return out;
}
