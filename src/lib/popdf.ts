/* (Dec 31, 16:57, Jacob, about the page his installer opens: "You should have a PDF version, maybe") The same PO on paper: the green top with
 * the stone, who, where and when, then the work as a table: how much, his price, his pay, each area under its floor. Made here, by the page
 * his link opens and by the office's own window. Never what the customer pays */
import { Pdf } from "./pdf";
import { groupsOf, MARK_D, type PoPage } from "./popage";
import { cash, cashLike } from "./poline";
import { memoAll } from "./memo";

const GREEN = "#2c4a3e", INK = "#23221e", GRAY = "#6f6a60", PALE = "#b3c9bd", CREAM = "#fbfaf7", LINE = "#e6e0d6";
const L = 42, R = 570, PAY = R, RATE = 478, QTY = 398, WORK = 262, FOOT = 742;

export const pdfName = (p: Pick<PoPage, "id" | "job" | "rev">) => `${[p.id, p.rev > 1 ? `revision ${p.rev}` : "", p.job].filter(Boolean).join(" ")}.pdf`.replace(/[^\w .-]+/g, "").replace(/\s+/g, " ");
export function poPdf(p: PoPage): Uint8Array<ArrayBuffer> {
  const d = new Pdf(), id = `${p.id}${p.rev > 1 ? `, revision ${p.rev}` : ""}`, where = p.address && p.address !== p.job ? p.address : "";
  const pay = cashLike(p.lines.map((l) => l.amount)), rate = cashLike(p.lines.map((l) => l.rate || 0));
  let y = 0;
  /* the top of the first page */
  d.page();
  const top = where ? 128 : 114;
  d.rect(0, 0, d.w, top, GREEN).path(MARK_D, { x: 452, y: -18, scale: 1.55, from: [198, 9], color: "#325244", in: [0, 0, d.w, top - 1] });
  d.path(MARK_D, { x: L, y: 30, scale: 0.19, from: [198, 9], color: CREAM }).text(L + 32, 48, "Cobblestone", { size: 15, bold: true, color: CREAM });
  d.text(R, 40, "Purchase order", { size: 9.5, color: PALE, at: "right" }).text(R, 56, id, { size: 13, bold: true, color: CREAM, at: "right" });
  const name = d.wrap(p.job, 500, 21, true)[0] || p.job;
  d.text(L, 92, name, { size: 21, bold: true, color: CREAM });
  if (where) d.text(L, 110, d.wrap(where, 520, 10.5)[0], { size: 10.5, color: PALE });
  /* who, when, and how much */
  y = top + 24;
  const facts = [["Installer", p.full || p.name], p.sent ? ["Sent", p.sent] : null, p.start ? ["Starts", p.start] : null, p.answer ? [p.answer.ok ? "Accepted" : "Not taken", p.answer.day || (p.answer.ok ? "Yes" : "")] : null].filter((x): x is string[] => !!x && !!x[1]);
  let x = L;
  facts.forEach(([k, v]) => { d.text(x, y, k, { size: 9, color: GRAY }).text(x, y + 14, v, { size: 11, bold: true }); x += Math.max(82, Math.max(d.width(v, 11, true), d.width(k, 9)) + 28); });
  d.text(R, y, "Pay", { size: 9, color: GRAY, at: "right" }).text(R, y + 16, cash(p.total), { size: 17, bold: true, color: GREEN, at: "right" });
  y += 44;

  const heads = () => {
    d.text(L, y, "Work", { size: 9, color: GRAY }).text(QTY, y, "How much", { size: 9, color: GRAY, at: "right" }).text(RATE, y, "Price", { size: 9, color: GRAY, at: "right" }).text(PAY, y, "Pay", { size: 9, color: GRAY, at: "right" });
    y += 7; d.line(L, y, R, y, "#bdb6aa", 0.8);
  };
  const next = () => { d.page(); y = 40; d.text(L, y, `${id} · ${p.job}`, { size: 9.5, bold: true, color: GREEN }); y += 22; heads(); };
  const room = (h: number) => { if (y + h > FOOT) next(); };
  heads();
  for (const f of groupsOf(p.lines)) {
    if (f.floor) {
      room(78); y += 25;
      d.text(L, y, f.floor, { size: 13.5, bold: true, color: GREEN }).text(PAY, y, pay(f.sum), { size: 11.5, bold: true, color: GREEN, at: "right" });
      y += 9;
    }
    for (const a of f.areas) {
      const more = a.more ? d.wrap(a.more, 420, 9).slice(0, 2) : [], band = 21 + more.length * 11;
      const area = (again = "") => {
        d.rect(L - 8, y, R - L + 16, band, "#e8f0eb").text(L, y + 14, `${a.name || "The work"}${again}`, { size: 10.5, bold: true, color: "#243d33" }).text(PAY, y + 14, pay(a.sum), { size: 10.5, bold: true, color: "#243d33", at: "right" });
        more.forEach((t, i) => d.text(L, y + 25 + i * 11, t, { size: 9, color: "#55756a" }));
        y += band;
      };
      const has = !!(a.name || a.more);
      if (has) { room(band + 30); area(); } else if (f.floor) { d.line(L, y, R, y, "#cfdfd6"); }
      a.lines.forEach((l, i) => {
        const item = d.wrap(l.item, WORK, 10.5), said = memoAll(l.note, l.item), note = said ? d.wrap(said, WORK + 20, 9) : [], h = 13 + item.length * 13 + note.length * 11;
        if (y + h > FOOT) { next(); if (has) area(", continued"); }
        else if (i) d.line(L, y, R, y, LINE);
        const at = y + 16.5;
        item.forEach((t, k) => d.text(L, at + k * 13, t, { size: 10.5 }));
        note.forEach((t, k) => d.text(L, at + item.length * 13 - 1 + k * 11, t, { size: 9, color: GRAY }));
        if (l.qty) d.text(QTY, at, l.qty, { size: 10.5, at: "right" });
        if (l.rate) d.text(RATE, at, rate(l.rate), { size: 10.5, at: "right" });
        d.text(PAY, at, l.free && !l.amount ? "Included" : pay(l.amount), { size: 10.5, bold: !(l.free && !l.amount), color: l.free && !l.amount ? GRAY : INK, at: "right" });
        y += h;
      });
    }
  }
  if (y + 46 > FOOT) next();
  y += 12;
  d.rect(L - 8, y, R - L + 16, 32, GREEN).text(L, y + 20.5, "Total", { size: 12, bold: true, color: CREAM }).text(PAY, y + 21, pay(p.total), { size: 14, bold: true, color: CREAM, at: "right" });
  /* every page's foot */
  for (let i = 0; i < d.count; i++) d.goto(i).text(L, 768, "Cobblestone Tile Installation", { size: 8.5, color: GRAY }).text(R, 768, d.count > 1 ? `Page ${i + 1} of ${d.count}` : id, { size: 8.5, color: GRAY, at: "right" });
  return d.bytes(`${id} · ${p.job}`);
}
