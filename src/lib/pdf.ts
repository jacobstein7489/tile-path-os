/* (Dec 31, 16:57, Jacob: "You should have a PDF version") A PDF, written by hand: words in the two typefaces every reader has (Helvetica and
 * its bold), lines, filled shapes, and a drawing from an SVG's path. No library: the same on a phone, a computer and the server.
 * Everything is measured from the top left corner, in points (a letter page is 612 by 792) */
const nums = (t: string) => t.split(" ").map(Number);
/* how wide each letter is, in thousandths of its size, from the space on (Adobe's own numbers for these two) */
const WIDE = {
  r: nums("278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584 350 556 350 222 556 333 1000 556 556 333 1000 667 333 1000 350 611 350 350 222 222 333 333 350 556 1000 333 1000 500 333 944 350 500 667 278 333 556 556 556 556 260 556 333 737 370 556 584 333 737 333 400 584 333 333 333 556 537 278 333 333 365 556 834 834 834 611 667 667 667 667 667 667 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 500 556 556 556 556 278 278 278 278 556 556 556 556 556 556 556 584 611 556 556 556 556 500 556 500"),
  b: nums("278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584 350 556 350 278 556 500 1000 556 556 333 1000 667 333 1000 350 611 350 350 278 278 500 500 350 556 1000 333 1000 556 333 944 350 500 667 278 333 556 556 556 556 280 556 333 737 370 556 584 333 737 333 400 584 333 333 333 611 556 278 333 333 365 556 834 834 834 611 722 722 722 722 722 722 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 556 556 556 556 556 278 278 278 278 611 611 611 611 611 611 611 584 611 611 611 611 611 556 611 556"),
};
/* letters past the plain ones that these typefaces have, where Windows' own list keeps them */
const PAST: Record<string, number> = { "€": 128, "‚": 130, "ƒ": 131, "„": 132, "…": 133, "†": 134, "‡": 135, "ˆ": 136, "‰": 137, "Š": 138, "‹": 139, "Œ": 140, "Ž": 142, "‘": 145, "’": 146, "“": 147, "”": 148, "•": 149, "–": 150, "—": 151, "˜": 152, "™": 153, "š": 154, "›": 155, "œ": 156, "ž": 158, "Ÿ": 159 };
const LIKE: Record<string, string> = { "′": "'", "″": '"', "−": "-", "‑": "-", "‐": "-", "→": ">", "≤": "<=", "≥": ">=", "⅛": "1/8", "⅜": "3/8", "⅝": "5/8", "⅞": "7/8", "⅓": "1/3", "⅔": "2/3", "\u202f": " ", "\u2009": " ", "\t": " ", "\n": " ", "\r": " " };
/** the words, as this file can write them: each letter one byte. One it doesn't have loses its accent, else it's left out */
export function bytesOf(t: string): number[] {
  const out: number[] = [];
  for (const ch of String(t ?? "")) {
    for (const c of LIKE[ch] ?? ch) {
      const n = c.codePointAt(0)!;
      if ((n >= 32 && n < 127) || (n >= 160 && n < 256)) out.push(n === 173 ? 45 : n);
      else if (PAST[c]) out.push(PAST[c]);
      else { const b = c.normalize("NFD").charCodeAt(0); if (b >= 32 && b < 127 && c.normalize("NFD").length > 1) out.push(b); }
    }
  }
  return out;
}
type Say = { size?: number; bold?: boolean; color?: string; /** x is where it starts, or where it ends */ at?: "left" | "right" };
const n2 = (x: number) => String(Math.round(x * 100) / 100);
const paint = (hex: string) => [1, 3, 5].map((i) => n2(parseInt(hex.slice(i, i + 2), 16) / 255)).join(" ");

export class Pdf {
  readonly w = 612; readonly h = 792;
  private pages: string[][] = [];
  private on: string[] = [];
  get count() { return this.pages.length; }
  page() { this.on = []; this.pages.push(this.on); return this; }
  /** back to a page made before (its foot says how many there are) */
  goto(i: number) { this.on = this.pages[i]; return this; }
  width(t: string, size = 10, bold = false) { const l = WIDE[bold ? "b" : "r"]; return (bytesOf(t).reduce((k, b) => k + (l[b - 32] || 0), 0) * size) / 1000; }
  /** its lines, none wider than `max`: broken between words (a word wider than that, inside it) */
  wrap(t: string, max: number, size = 10, bold = false): string[] {
    const out: string[] = []; let now = "";
    for (const word of String(t || "").trim().split(/\s+/).filter(Boolean)) {
      let w = word;
      if (now && this.width(`${now} ${w}`, size, bold) <= max) { now += ` ${w}`; continue; }
      if (now) out.push(now);
      while (w.length > 1 && this.width(w, size, bold) > max) { let k = w.length - 1; while (k > 1 && this.width(w.slice(0, k), size, bold) > max) k--; out.push(w.slice(0, k)); w = w.slice(k); }
      now = w;
    }
    if (now) out.push(now);
    return out;
  }
  text(x: number, y: number, t: string, o: Say = {}) {
    const { size = 10, bold = false, color = "#23221e" } = o, b = bytesOf(t);
    if (!b.length) return this;
    const left = o.at === "right" ? x - this.width(t, size, bold) : x;
    const s = b.map((c) => (c === 40 || c === 41 || c === 92 ? `\\${String.fromCharCode(c)}` : c > 126 ? `\\${c.toString(8).padStart(3, "0")}` : String.fromCharCode(c))).join("");
    this.on.push(`BT /${bold ? "F2" : "F1"} ${n2(size)} Tf ${paint(color)} rg ${n2(left)} ${n2(this.h - y)} Td (${s}) Tj ET`);
    return this;
  }
  rect(x: number, y: number, w: number, h: number, color: string) { this.on.push(`${paint(color)} rg ${n2(x)} ${n2(this.h - y - h)} ${n2(w)} ${n2(h)} re f`); return this; }
  line(x1: number, y1: number, x2: number, y2: number, color: string, w = 0.6) { this.on.push(`${paint(color)} RG ${n2(w)} w ${n2(x1)} ${n2(this.h - y1)} m ${n2(x2)} ${n2(this.h - y2)} l S`); return this; }
  /** an SVG path of whole coordinates (M, L, C, Z), its own (x0, y0) put at (x, y). in: only what falls inside this box shows */
  path(d: string, o: { x: number; y: number; scale: number; from: [number, number]; color: string; in?: [number, number, number, number] }) {
    const X = (v: number) => n2(o.x + (v - o.from[0]) * o.scale), Y = (v: number) => n2(this.h - o.y - (v - o.from[1]) * o.scale), ops: string[] = [];
    for (const [, c, rest] of d.matchAll(/([MLCZ])([^MLCZ]*)/g)) {
      const v = (rest.match(/-?[\d.]+/g) || []).map(Number), step = c === "C" ? 6 : 2;
      if (c === "Z") { ops.push("h"); continue; }
      for (let i = 0; i + step <= v.length; i += step) ops.push(`${v.slice(i, i + step).map((z, k) => (k % 2 ? Y(z) : X(z))).join(" ")} ${c === "C" ? "c" : c === "M" && !i ? "m" : "l"}`);
    }
    const b = o.in;
    this.on.push(`q ${b ? `${n2(b[0])} ${n2(this.h - b[1] - b[3])} ${n2(b[2])} ${n2(b[3])} re W n ` : ""}${paint(o.color)} rg ${ops.join(" ")} f Q`);
    return this;
  }
  /** the file */
  bytes(title: string): Uint8Array<ArrayBuffer> {
    const objs: string[] = [], add = (s: string) => objs.push(s), n = this.pages.length;
    const str = (t: string) => `(${bytesOf(t).map((c) => (c === 40 || c === 41 || c === 92 ? `\\${String.fromCharCode(c)}` : c > 126 ? `\\${c.toString(8).padStart(3, "0")}` : String.fromCharCode(c))).join("")})`;
    add("<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /DisplayDocTitle true >> >>");
    add(`<< /Type /Pages /Count ${n} /Kids [${this.pages.map((_, i) => `${6 + i * 2} 0 R`).join(" ")}] >>`);
    add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    add(`<< /Title ${str(title)} /Producer (Cobblestone Tile OS) >>`);
    this.pages.forEach((ops, i) => {
      const s = ops.join("\n");
      add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.w} ${this.h}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${7 + i * 2} 0 R >>`);
      add(`<< /Length ${s.length} >>\nstream\n${s}\nendstream`);
    });
    let out = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"; const at: number[] = [];
    objs.forEach((s, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${s}\nendobj\n`; });
    const xref = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((x) => `${String(x).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    const u = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) u[i] = out.charCodeAt(i) & 255;
    return u;
  }
}
