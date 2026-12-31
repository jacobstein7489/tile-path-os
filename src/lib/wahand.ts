/* (Dec 30, 20:51, Jacob: "Imagine I have this running with tons of accounts and suddenly, boom, no one can WhatsApp us… We can't afford
 * that"; 20:53: "we rely on WhatsApp, they rely on WhatsApp… If we don't do anything wrong, then why?") The office's number was closed by
 * Meta's computers a few days after software was connected to it, and honest businesses it happened to weren't told why. So WhatsApp goes
 * by hand, always: Tile OS writes the message and opens his chat, and the person taps send there. It's WhatsApp's own "click to chat":
 * nothing is connected to the number, there's nothing for Meta to approve, and a group works too. Tile OS itself never sends anything to
 * WhatsApp or Meta, unless the admin connects another number on purpose, one that can be lost (Settings, WhatsApp: `waSoft`) */
export const byHand = (rules?: { waSoft?: boolean } | null): boolean => rules?.waSoft !== true;
/** why the server didn't send it, for an app still open from before */
export const HAND = "WhatsApp goes from your own phone";

/** (Dec 31, 8:08, Jacob: "Everything was working fine till you told me to send for approval") Before software may write to someone first, Meta
 *  approves the wording. Nine of those went to Meta from here on Dec 29, from an account a few days old, and the number was closed minutes
 *  later. So they're off: never sent to Meta, never used, and there's no button for it. Reading what comes in never needed them, and neither
 *  does answering someone who wrote in the last day; whoever didn't, hears from us from our own WhatsApp. (`waForms`: nothing in the app
 *  turns it on) */
export const formsOff = (rules?: { waForms?: boolean } | null): boolean => rules?.waForms !== true;
export const FIRST = "The first message goes from your own WhatsApp";

/* ---- (Dec 31) by hand, and Tile OS reads the number too: what he sent from his own phone comes back as "we wrote this" ---- */
const flat = (t?: string) => String(t || "").replace(/[\u200b-\u200f\u2060\ufeff]/g, "").replace(/\s+/g, " ").trim();
/** is what came back the one he opened from here? The same words (and its link after them), up to two days later (it was left open); or
 *  changed a little before he sent it, within a quarter of an hour */
export function sameSent(mine: string | undefined, back: string | undefined, minutes: number): boolean {
  const a = flat(mine), b = flat(back);
  if (!a || !b || minutes < -2 || minutes > 2880) return false;
  if (a === b || (a.length > 7 && b.startsWith(a + " ") && /https?:\/\//.test(b.slice(a.length)))) return true;
  if (minutes > 15) return false;
  const his = new Set(b.toLowerCase().split(" ")), w = Array.from(new Set(a.toLowerCase().split(" ")));
  return w.length > 3 && w.filter((x) => his.has(x)).length >= Math.ceil(w.length * 0.6);
}
type Line = { id: string; jobId?: string; wa?: { from?: string; to?: string; body?: string; at?: string; echo?: boolean; by?: string; sid?: string } };
const ten = (p?: string) => String(p || "").replace(/\D/g, "").slice(-10);
/** minutes from one to the other */
export const minsTo = (a?: string, b?: string): number => (Date.parse(b || "") - Date.parse(a || "")) / 60_000;
/** each thing we said, once: the line Tile OS wrote down when he pressed Send, and the same one as WhatsApp tells it back. What stays is
 *  WhatsApp's (its time, his last words), with whose it was and which job */
export function onceEach<T extends Line>(list: T[]): T[] {
  const mine = list.filter((n) => n.wa?.echo && !n.wa.to && !!n.wa.by && !n.wa.sid);
  if (!mine.length) return list;
  const back = list.filter((n) => n.wa?.echo && !!n.wa.to && !n.wa.by), of = new Map<string, T>(), gone = new Set<string>();
  for (const m of mine) {
    const b = back.find((x) => !of.has(x.id) && ten(x.wa!.from) === ten(m.wa!.from) && sameSent(m.wa!.body, x.wa!.body, minsTo(m.wa!.at, x.wa!.at)));
    if (b) { of.set(b.id, m); gone.add(m.id); }
  }
  return gone.size ? list.filter((n) => !gone.has(n.id)).map((n) => { const m = of.get(n.id); return m ? { ...n, jobId: n.jobId || m.jobId, wa: { ...n.wa, by: m.wa!.by } } : n; }) : list;
}
