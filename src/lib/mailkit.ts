/* What every email Tile OS sends is made of: the company's logo on top, the message, the company's name under it; what it's
 * about in one box; one button. The app and the server write their emails with it, so they look the same.
 * (Dec 28, 19:19, Jacob: "you want to make different styles, fonts, whatever. Or if you can make it beautiful, that's fine
 * too") Three looks, picked in Settings, Email: the logo on Cobblestone's green, on white with a green line, or a plain
 * letter; its letters clean or classic. Made of tables: Outlook draws those and little else */
const SITE = "https://cobblestone.lovable.app";
export const mailEsc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const esc = mailEsc;
export type MailStyle = "green" | "light" | "plain";
export type MailFont = "clean" | "classic";
/** (Dec 28) what Settings → Email says for every one: the company's own logo, the small line at the bottom, how it looks */
export type MailLook = { logo?: string; foot?: string; style?: MailStyle; font?: MailFont };
const FONT = { clean: "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif", classic: "Georgia,'Times New Roman',Times,serif" };
const GREEN = "#2c4a3e", CREAM = "#f7f4ed", INK = "#23221e";
const T = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';

export function mailFrame(inner: string, look: MailLook = {}): string {
  const font = FONT[look.font || "clean"], style = look.style || "green", foot = esc(look.foot || "Cobblestone Tile Installation").replace(/\n/g, "<br>");
  /* the words of its name when the picture doesn't load: in a color that shows on what's behind it */
  const own = look.logo ? `${SITE}/api/logo?v=${encodeURIComponent(look.logo)}` : "";
  const logo = (color: string) => own
    ? `<img src="${own}" width="140" alt="Cobblestone Tile Installation" style="display:block;width:140px;height:auto;border:0;color:${color};font:600 17px/1.3 ${font}">`
    : `<img src="${SITE}/${color === CREAM ? "logo-email-white" : "logo-email-wide"}.png" width="188" height="32" alt="Cobblestone" style="display:block;width:188px;height:32px;border:0;color:${color};font:600 20px/32px ${font}">`;
  if (style === "plain") return `<div data-look="plain" style="font:16px/1.6 ${font};color:${INK};max-width:600px">
<div style="margin:0 0 22px">${logo(GREEN)}</div>
${inner}
<p style="margin:26px 0 0;padding-top:14px;border-top:1px solid #e6e0d6;font-size:13px;line-height:1.5;color:#7b766b">${foot}</p>
</div>`;
  /* the company's own logo is drawn for white: it's never put on the green */
  const green = style === "green" && !own;
  const top = green
    ? `<td bgcolor="${GREEN}" style="background:${GREEN};padding:26px 30px;border-radius:20px 20px 0 0">${logo(CREAM)}</td>`
    : `<td style="border-top:6px solid ${GREEN};border-radius:20px 20px 0 0;padding:26px 30px 0">${logo(GREEN)}</td>`;
  return `<table ${T} width="100%" bgcolor="#efebe4" style="background:#efebe4;width:100%"><tr><td align="center" style="padding:22px 10px">
<table ${T} width="600" style="width:100%;max-width:600px;background:#ffffff;border-radius:20px;border-collapse:separate" bgcolor="#ffffff">
<tr>${top}</tr>
<tr><td style="padding:26px 30px 30px;font:16px/1.6 ${font};color:${INK};text-align:left">
${inner}
</td></tr></table>
<table ${T} width="600" style="width:100%;max-width:600px"><tr><td align="center" style="padding:16px 24px 6px;font:13px/1.5 ${font};color:#7b766b;text-align:center">${foot}</td></tr></table>
</td></tr></table>`;
}
/** one button, in Cobblestone's green (a table: Outlook keeps its size and its color) */
export const mailButton = (link: string, words: string) => `<table ${T} style="margin:20px 0"><tr><td bgcolor="${GREEN}" style="background:${GREEN};border-radius:12px"><a href="${esc(link)}" style="display:inline-block;padding:14px 26px;font-weight:700;color:${CREAM};text-decoration:none;border-radius:12px">${esc(words)}</a></td></tr></table>`;
/** what it's about, in one box: a small line, how much, what for, and its one button */
export const mailCard = (o: { top: string; big: string; sub: string; link?: string; button?: string }) => `<table ${T} width="100%" style="width:100%;margin:20px 0;border-collapse:separate;background:#f0f5f2;border-radius:16px" bgcolor="#f0f5f2"><tr><td style="padding:22px 24px">
<div style="font-size:15px;line-height:1.4;color:#5a7a6c">${esc(o.top)}</div>
${o.big ? `<div style="margin-top:4px;font-size:36px;line-height:1.15;font-weight:700;letter-spacing:-.02em;color:#243d33">${esc(o.big)}</div>` : ""}
${o.sub ? `<div style="margin-top:6px;font-size:15px;line-height:1.45;color:#5a7a6c">${esc(o.sub)}</div>` : ""}
${o.link ? mailButton(o.link, o.button || "Open it").replace("margin:20px 0", "margin:18px 0 0") : ""}
</td></tr></table>`;
/** typed words as an email's paragraphs: a blank line between two, a line break kept */
export const mailParas = (text: string) => text.trim().split(/\n\s*\n/).filter((x) => x.trim()).map((x) => `<p style="margin:0 0 14px">${esc(x.trim()).replace(/\n/g, "<br>")}</p>`).join("\n");
export const mailTable = (head: string[], rows: string[][], total?: [string, string]) => `<table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:16px 0;font-size:15px">
<tr>${head.map((h, i) => `<th style="text-align:${i ? "right" : "left"};padding:8px 6px;border-bottom:1px solid #d9d3c9;color:#6f6a60;font-weight:600">${esc(h)}</th>`).join("")}</tr>
${rows.map((r) => `<tr>${r.map((c, i) => `<td style="text-align:${i ? "right" : "left"};padding:9px 6px;border-bottom:1px solid #ece8e1">${esc(c)}</td>`).join("")}</tr>`).join("\n")}
${total ? `<tr><td colspan="${head.length - 1}" style="text-align:right;padding:11px 6px;font-weight:700">${esc(total[0])}</td><td style="text-align:right;padding:11px 6px;font-weight:700">${esc(total[1])}</td></tr>` : ""}
</table>`;
/** how big a job is, in a few words: "14 areas, 62 lines" */
export function sizeOf(lines: { room?: string }[]): string {
  const n = new Set(lines.map((l) => (l.room || "").trim().toLowerCase()).filter(Boolean)).size, k = lines.length;
  return [n > 1 ? `${n} areas` : "", k ? `${k} ${k === 1 ? "line" : "lines"}` : ""].filter(Boolean).join(", ");
}
/** (Dec 28, 19:19, Jacob: "it comes up as a huge list. Very nasty… It should be very simple with a nice link") an email that
 *  brings someone to a page: a line of words, the job and how much, one button. The work itself is on the page */
export const briefMail = (o: { first: string; say: string; job: string; total: string; sub?: string; link: string; button: string; from: string; /** Settings → Email */ look?: MailLook; sign?: string }) => mailFrame(`${mailParas(`Hi ${o.first},\n\n${o.say}`)}
${mailCard({ top: o.job, big: o.total, sub: o.sub || "", link: o.link, button: o.button })}
${mailParas(o.sign || `Thank you,\n${o.from}\nCobblestone Tile`)}`, o.look);
