/* What every email Tile OS sends is made of: the company's logo on top, the message, the company's name under it; a table
 * of the work; one button. The app and the server write their emails with it, so they look the same */
const SITE = "https://cobblestone.lovable.app";
export const mailEsc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const esc = mailEsc;
export const mailFrame = (inner: string) => `<div style="font:15px/1.55 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1c1b18;max-width:640px">
<img src="${SITE}/logo-email.png" width="130" alt="Cobblestone Tile Installation" style="display:block;width:130px;height:auto;border:0;margin:0 0 18px">
${inner}
<p style="margin:22px 0 0;padding-top:12px;border-top:1px solid #ece7df;font-size:12px;color:#8a857b">Cobblestone Tile Installation</p>
</div>`;
export const mailTable = (head: string[], rows: string[][], total?: [string, string]) => `<table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:14px 0;font-size:14px">
<tr>${head.map((h, i) => `<th style="text-align:${i ? "right" : "left"};padding:8px 6px;border-bottom:1px solid #d9d3c9;color:#5b5f68;font-weight:600">${esc(h)}</th>`).join("")}</tr>
${rows.map((r) => `<tr>${r.map((c, i) => `<td style="text-align:${i ? "right" : "left"};padding:8px 6px;border-bottom:1px solid #ece8e1">${esc(c)}</td>`).join("")}</tr>`).join("\n")}
${total ? `<tr><td colspan="${head.length - 1}" style="text-align:right;padding:10px 6px;font-weight:700">${esc(total[0])}</td><td style="text-align:right;padding:10px 6px;font-weight:700">${esc(total[1])}</td></tr>` : ""}
</table>`;
export const mailButton = (link: string, words: string) => `<p><a href="${esc(link)}" style="display:inline-block;background:#2650cf;color:#fff;text-decoration:none;font-weight:600;border-radius:12px;padding:12px 20px">${esc(words)}</a></p>`;
type L = { item: string; qty: string; amount: number; room?: string };
const cash = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
/** an email with the work on it and one button: a PO to an installer, one to look over, a job someone's asked about */
export const workMail = (o: { first: string; say: string; link?: string; button?: string; site: string; lines: L[]; from: string; pay?: string }) => mailFrame(`<p>Hi ${esc(o.first)},</p>
<p>${esc(o.say)}</p>
${o.link ? mailButton(o.link, o.button || "Open it") : ""}
<p style="margin:0"><b>Job site:</b> ${esc(o.site)}</p>
${mailTable(["Work", "Qty", o.pay || "Amount"], o.lines.map((l) => [l.room ? `${l.room}: ${l.item}` : l.item, l.qty, cash(l.amount)]), ["Total", cash(o.lines.reduce((n, l) => n + l.amount, 0))])}
<p>Thank you,<br>${esc(o.from)}<br>Cobblestone Tile</p>`);
