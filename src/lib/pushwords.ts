/* (Dec 30, 20:16, Jacob: "you see how the things come on, like a whole sentence. I think we can cut it down to what it needs
 * to say") What a phone says: on top what it is, in a few words; under it the job and the one thing to know. Never a
 * sentence, never the job twice. (The "from Tile OS" between the two is the iPhone's own: it puts it on everything that comes
 * from an app added from a website, and nothing here can take it off.)
 * No store and no server here: remind.server, tellus.server and chatdue say it with these, and it's tested on its own. */

const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const up1 = (w: string) => w.replace(/[a-z]/i, (c) => c.toUpperCase());
/* a street's last word, a state, a side of town, and the small words */
const STREET = new Set("st ave av pl rd ct ln dr blvd ter cir hwy pkwy sq ste apt fl".split(" "));
const AS_IS = new Set("NJ NY PA CT N S E W NE NW SE SW II III IV LLC".split(" "));
const SMALL = new Set("of and the at in on by for".split(" "));

/** a job's name the way an address is written: "48 Harbor ct" is "48 Harbor Ct", "119 PARK PLACE" is "119 Park Place" */
export function place(name?: string): string {
  const x = String(name || "").trim().replace(/\s+/g, " ");
  /* all in capitals: typed with the caps lock on. One word in capitals among others is a name of its own ("JCC gym") */
  const loud = !/[a-z]/.test(x) && /[A-Z]{4}/.test(x);
  return x.split(" ").map((w, i) => {
    const bare = w.replace(/[^\p{L}\d]/gu, ""), low = bare.toLowerCase();
    if (!bare) return w;
    if (/^\d+(st|nd|rd|th)$/i.test(bare)) return w.toLowerCase();
    if (/\d/.test(bare)) return w;
    if (STREET.has(low) && i > 0 && !(bare === "CT" && !loud && /,\s*$/.test(x.split(" ")[i - 1] || ""))) return up1(w.toLowerCase());
    if (AS_IS.has(bare)) return w;
    if (SMALL.has(low) && i > 0) return loud ? w.toLowerCase() : w;
    if (loud && bare.length > 1 && /[AEIOUY]/.test(bare)) return up1(w.toLowerCase());
    return bare === low ? up1(w) : w;
  }).join(" ");
}
/** a person's name: "leo" is "Leo", "the office" at the start is "The office" */
export function person(name?: string): string {
  const x = String(name || "").trim().replace(/\s+/g, " ");
  if (/^the /i.test(x)) return up1(x);
  return x.split(" ").map((w) => (w === w.toLowerCase() || (w === w.toUpperCase() && w.length > 2) ? up1(w.toLowerCase()) : w)).join(" ");
}
/** his first name, off his record; not on it: the other one given */
export const firstName = (who?: { first?: unknown; name?: unknown } | null, other?: string): string => person(String(who?.first || "").trim() || String(who?.name || "").trim().split(" ")[0] || other);
/** a to-do's words without the job in them: it's on the line under them. "Bring to 48 Harbor Lane: Tile" is "Bring Tile" */
export function bare(title: string, job?: string): string {
  const t = String(title || "").trim();
  if (!job) return t;
  const j = esc(job.trim());
  return t.replace(new RegExp(`^Bring to ${j}:\\s*`, "i"), "Bring ").replace(new RegExp(`\\s*(?:[—–·,:-]|\\bat|\\bfor|\\bto|\\bin)\\s*${j}\\.?$`, "i"), "").trim() || t;
}
/** the line under it: what's there, with a dot between */
export const under = (...x: (string | undefined | null | false)[]): string => x.filter(Boolean).join(" · ");
/** which job, unless the words over it say it already */
export const jobUnder = (said: string, job?: string): string => (job && !said.toLowerCase().includes(job.trim().toLowerCase()) ? place(job) : "");
/** what someone wrote: whole words, and no more than a phone shows */
export function fit(x: string | undefined, most = 120): string {
  const t = String(x || "").replace(/\s+/g, " ").trim();
  if (t.length <= most) return t;
  const cut = t.slice(0, most - 2), at = cut.lastIndexOf(" ");
  return `${(at > most / 2 ? cut.slice(0, at) : cut).replace(/[\s,.;:·-]+$/, "")}...${/^“/.test(t) ? "”" : ""}`;
}
/** "3 to-dos", "1 project" */
export const some = (n: number, one: string): string => `${n} ${one}${n === 1 ? "" : "s"}`;
