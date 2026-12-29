/* (Dec 28, 20:56, Jacob, looking at #2065: "you put laundry as the header, as if laundry represents all the below… each
 * section is separate… make sure it copies exactly from the estimate") What's a heading on an estimate from QuickBooks: a
 * floor ("U/S", "2ND FL") or a room ("TUB BATHROOM #1(8.25x10 -26 -2doors) 8' ceiling - half tiled"), and what's only a
 * note. One answer for the opened estimate, a PO's areas, the rooms of a project and an estimate being changed */

/** QuickBooks' "-" product, what most headings are on */
export const isDash = (t?: string) => /^[\s\-–—.]+$/.test(t || "");
/** the words it starts with, before his number and his measurements: "TUB BATHROOM" */
export const leadOf = (t: string) => {
  const x = (t.trim().split("\n")[0] || "").replace(/^[\s\-–—•*:.]+/, "");
  const cut = (y: string) => y.split(/\s*[(\d#:,;|–—]|\s+-|-\s/)[0].trim();
  /* "1ST FLOOR", "3 BATHROOMS": the number first */
  return cut(x) || cut(x.replace(/^\(?\d+(?:st|nd|rd|th)?\)?[\s.)\-–—:]*/i, ""));
};
const PLACE = /\b(?:bath(?:room)?s?|powder|kitchen(?:ette)?s?|laundry|mud\s?-?room|foyer|hall(?:way)?s?|entry(?:way)?|entrance|pantry|closets?|showers?|tub|basement|bsmt|attic|porch|patio|deck|garage|office|bed\s?rooms?|dining|living|family|play\s?room|den|lobby|vestibule|stairs?|staircase|steps|landing|fireplace|back\s?splash|bar|butler'?s?|pool|mikv[ae]h?|s[u]c?[ck]+ah|gym|sauna|steam|toilet|wc|water\s?closet|floor|level|upstairs|downstairs|u\/s|d\/s|master|guest|suite|unit|apt|apartment|elevator|corridor|common|exterior|outside|interior|area|rooms?)\b/i;
/* a sentence about the work or the price, not the name of a place */
const WORK = /\b(?:install\w*|suppl(?:y|ies|ied)|provid\w*|remov\w*|demo(?:lition)?|cut(?:s|ting)?|wrap\w*|set(?:s|ting)?|prep\w*|waterproof\w*|grout\w*|seal\w*|caulk\w*|leveling|levelling|will|shall|must|should|are|is|to be|done|labou?r|materials?)\b/i;
const NOTE = /^(?:note|notes|n\.?b\.?|please|price|pricing|total|sub-?total|discount|option(?:al)?|alternate|thank|deposit|payment|balance|terms|allowance)\b|\b(?:includ\w*|exclud\w*|described|as above|by others|not in)\b/i;

/** a line with no price on it: is it the name of a floor or a room? (`item`: QuickBooks' product on it, if any) */
export function headish(text: string, item?: string): boolean {
  const t = text.trim();
  if (!t) return false;
  if (item && isDash(item)) return true;
  const first = t.split("\n")[0].trim(), lead = leadOf(t);
  if (!lead || first.length > 140 || NOTE.test(first)) return false;
  const caps = /[A-Z]/.test(lead) && lead === lead.toUpperCase(), place = PLACE.test(lead);
  /* on a product of its own ("BATHROOM #2 (Master Bath)" is one): only when it reads as a place */
  if (item) return place && !WORK.test(lead) && (caps || PLACE.test(leadOf(item)));
  if (caps && (lead.match(/[A-Z]/g) || []).length > 1) return true;
  return place && !WORK.test(lead) && lead.split(/\s+/).length <= 5;
}
/** a line of an estimate that's a heading */
export const isHeading = (l: { desc?: string; item?: string; amount: number; rate?: number }) => !l.amount && !l.rate && headish(l.desc || "", l.item);

/** a heading taken apart, in its own words: "TUB BATHROOM #1" and "(8.25x10 -26 -2doors) 8' ceiling - half tiled" */
export function headParts(t: string): { name: string; more: string } {
  const x = t.trim().replace(/\s+/g, " ").replace(/^[\-–—•*:\s]+/, "");
  const m = /^((?:\d+(?:st|nd|rd|th)\s+)?[^(\d#:|–—]*?(?:\s*#\s*\d+[a-z]?|\s\d{1,4}(?=$|\s*[(:|–—]|\s+-))?)\s*((?:[(\d:|–—]|\s-\s?|-\s).*)?$/i.exec(x);
  const name = (m?.[1] || "").replace(/[\s\-–—:|,]+$/, "").trim(), more = (m?.[2] || "").replace(/^[\s:|–—]+|^\s*-\s+/, "").trim();
  return name && more ? { name, more } : { name: x, more: "" };
}
/** …the way a PO says it: "Tub bathroom #1", and small under it "8.25x10 -26 -2doors · 8' ceiling - half tiled" */
export function areaParts(room: string): { name: string; more: string } {
  const h = headParts(room), shout = /[A-Z]{3}/.test(h.name) && h.name === h.name.toUpperCase(), n = shout ? h.name.toLowerCase() : h.name;
  return { name: n.charAt(0).toUpperCase() + n.slice(1), more: h.more.replace(/^\(([^)]*)\)\s*[-–—:]?\s*/, (_, x: string) => `${x.trim()} · `).replace(/\s*·\s*$/, "").trim() };
}
