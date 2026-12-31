/* (Dec 30, 20:51, Jacob: "Imagine I have this running with tons of accounts and suddenly, boom, no one can WhatsApp us… We can't afford
 * that"; 20:53: "we rely on WhatsApp, they rely on WhatsApp… If we don't do anything wrong, then why?") The office's number was closed by
 * Meta's computers a few days after software was connected to it, and honest businesses it happened to weren't told why. So WhatsApp goes
 * by hand, always: Tile OS writes the message and opens his chat, and the person taps send there. It's WhatsApp's own "click to chat":
 * nothing is connected to the number, there's nothing for Meta to approve, and a group works too. Tile OS itself never sends anything to
 * WhatsApp or Meta, unless the admin connects another number on purpose, one that can be lost (Settings, WhatsApp: `waSoft`) */
export const byHand = (rules?: { waSoft?: boolean } | null): boolean => rules?.waSoft !== true;
/** why the server didn't send it, for an app still open from before */
export const HAND = "WhatsApp goes from your own phone";
