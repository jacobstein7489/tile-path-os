/** words as they are, never as HTML */
export const esc = (x: unknown) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
export const mapsTo = (a: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a)}`;
const STREET = /^(?:st|str|street|rd|road|ave?|avenue|ln|lane|dr|drive|ct|court|pl|place|blvd|boulevard|way|ter|terrace|cir|circle|pkwy|parkway|hwy|highway|sq|square|trl|trail)\b/i;
/** what an address says beyond the job's own name: "48 Harbor Lane" is at "Toms River, NJ 08753". The same as its name: nothing. A name that stops
 *  in the middle of its street ("828 Clyde", at 828 Clyde St): all of it */
export const beyond = (name: string, a: string): string => {
  const n = name.trim(), at = a.trim(), rest = at.slice(n.length);
  if (at.toLowerCase() === n.toLowerCase()) return "";
  if (!at.toLowerCase().startsWith(n.toLowerCase()) || !/^[\s,]/.test(rest)) return at;
  const more = rest.replace(/^[\s,]+/, "");
  return STREET.test(more) ? at : more;
};
