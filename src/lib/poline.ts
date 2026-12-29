/* (Dec 26) An installer's PO, its lines: worked out and said the same way on the office's screens, on the page someone
 * looks it over on, and on the installer's own. No store, no server */
export type Line = { item: string; qty: string; amount: number; itemId?: string; n?: number; rate?: number; room?: string; floor?: string; note?: string };
/** (Dec 28, 19:19, Jacob: "it says check the PO, opens up a 404 message") what the published site answers when it has the
 *  PO pages this code makes links to (routes/p/$token, "ready"). An older one doesn't: a link to it would open a 404 */
export const PAGES = "tileos-pages 4";
/** a line said by itself: "Floor tile, Laundry room" */
export const named = (l: Pick<Line, "item" | "room">) => (l.room ? `${l.item}, ${l.room}` : l.item);

export const cash = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
export const sumOf = (ls: { amount: number }[]) => ls.reduce((n, l) => n + (Number(l.amount) || 0), 0);
export const unitOf = (l: Pick<Line, "qty">) => String(l.qty || "").replace(/^[\d,.\s]+/, "").trim();
const num = (v: unknown) => { const n = Number(String(v ?? "").replace(/[^\d.]/g, "")); return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0; };

/** the same lines: the check that what someone answers is what he saw */
export function stampOf(ls: Line[]): string {
  let h = 5381;
  for (const c of JSON.stringify(ls.map((l) => [l.item, l.qty, l.n || 0, l.rate || 0, l.amount]))) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0;
  return h.toString(36);
}

/** the boxes of a page, back as lines. k: which line of the PO it was (none: a new one). A box left alone keeps what was
 *  there; how much or the rate changed: his pay is worked out; the pay typed in: it's the pay, and the rate follows */
export function linesFrom(had: Line[], f: { k: string[]; item?: string[]; qty?: string[]; rate?: string[]; pay?: string[] }): Line[] {
  const out: Line[] = [];
  /* (Dec 28) a whole house is well over 60 lines: none of them is left off */
  f.k.slice(0, 1000).forEach((k, i) => {
    const was = k !== "" ? had[Number(k)] : undefined;
    const item = (f.item?.[i] ?? was?.item ?? "").replace(/\s+/g, " ").trim().slice(0, 200) || was?.item || "";
    const n = f.qty ? num(f.qty[i]) : was?.n || 0, rate = f.rate ? num(f.rate[i]) : was?.rate || 0, pay = f.pay ? num(f.pay[i]) : was?.amount || 0;
    if (!was) { if (item || pay) out.push({ item: item || "More work", qty: n ? n.toLocaleString("en-US") : "", amount: pay || Math.round(n * rate), ...(n ? { n } : {}), ...(rate ? { rate } : {}) }); return; }
    const u = unitOf(was), nNew = f.qty ? n !== (was.n || 0) : false, rNew = f.rate ? rate !== (was.rate || 0) : false, pNew = pay !== was.amount;
    const l: Line = { ...was, item };
    if (nNew) { l.n = n || undefined; l.qty = n ? `${n.toLocaleString("en-US")} ${u}`.trim() : was.n ? u : was.qty; }
    const q = nNew ? n : was.n || 0;
    if (pNew && !(q && rate && Math.round(q * rate) === Math.round(pay))) { l.amount = pay; l.rate = q ? Math.round((pay / q) * 100) / 100 || undefined : was.rate; }
    else if (nNew || rNew) { l.rate = rate || undefined; l.amount = q && rate ? Math.round(q * rate) : pay; }
    out.push(l);
  });
  return out;
}

/** what changed between two, in words: "Walls: $6 → $5.50", "Floor: 100 SF → 120 SF", "Added Niche, $150", "Took off Saddles" */
export function changesOf(a: Line[], b: Line[]): string[] {
  const out: string[] = [];
  const left = [...a];
  for (const l of b) {
    /* the same line: the same work in the same room (then the same work at all) */
    const here = (x: Line) => (x.room || "") === (l.room || "");
    let i = left.findIndex((x) => here(x) && x.itemId && x.itemId === l.itemId && x.item === l.item && (x.note || "") === (l.note || ""));
    if (i < 0) i = left.findIndex((x) => here(x) && ((x.itemId && x.itemId === l.itemId) || x.item === l.item));
    if (i < 0) { out.push(`Added ${named(l)}, ${cash(l.amount)}`); continue; }
    const [x] = left.splice(i, 1);
    const w: string[] = [];
    if (x.item !== l.item) w.push(`now “${l.item}”`);
    if ((x.n || 0) !== (l.n || 0)) w.push(`${x.qty || "no quantity"} → ${l.qty || "no quantity"}`);
    if ((x.rate || 0) !== (l.rate || 0)) w.push(`${x.rate ? cash(x.rate) : "no rate"} → ${l.rate ? cash(l.rate) : "no rate"}`);
    else if (x.amount !== l.amount && !w.length) w.push(`${cash(x.amount)} → ${cash(l.amount)}`);
    if (w.length) out.push(`${named(x)}: ${w.join(", ")}`);
  }
  left.forEach((x) => out.push(`Took off ${named(x)}`));
  return out;
}
