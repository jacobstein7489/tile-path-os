/* (Dec 29, 10:51, Jacob: "it's like a funny link. You don't see what's going on") A page of ours in a WhatsApp message. Its
 * address isn't in the words: the message has a button that opens it (WhatsApp's own), and Tile OS shows it the same way.
 * One place for all of it: what's sent (telnyx.server), what the chat shows, and what you see before it goes */
export type OurPage = {
  url: string; kind: "po" | "check" | "ask" | "day" | "jobs" | "list" | /** (Dec 29) a job's chat message */ "chat";
  /** the PO, or the question that went to a few */ id?: string;
  /** the installer it's for */ crew?: string;
  /** the button's words (WhatsApp: twenty letters at most) */ button: string;
};
const BUTTON: Record<OurPage["kind"], string> = { po: "Open the PO", check: "Check the PO", ask: "See the job", day: "See the update", jobs: "See the jobs", list: "See the list", chat: "Open it" };
const ONE = /https:\/\/cobblestone\.lovable\.app\/([plv])\/([\w.-]*[\w-])/;

export function pageOf(url?: string): OurPage | null {
  const m = ONE.exec(url || "");
  if (!m) return null;
  const at = m[2].split("."), kind: OurPage["kind"] = m[1] === "l" ? "list" : m[1] === "v" ? (at[0] === "d" ? "jobs" : at[0] === "m" ? "chat" : "day") : at[0] === "c" ? "check" : at[0] === "a" ? "ask" : "po";
  return { url: m[0], kind, button: BUTTON[kind], ...(kind === "check" || kind === "ask" ? { id: at[1], ...(kind === "ask" ? { crew: at[2] } : {}) } : kind === "po" ? { id: at[0], crew: at[1] } : {}) };
}

/** a message's words without the address, and the page it opens. No page of ours in it, or more than one: as it is */
export function splitPage(text: string): { words: string; page: OurPage | null } {
  const page = pageOf(text);
  if (!page || text.split(page.url.slice(0, 32)).length > 2) return { words: text, page: null };
  const [a, b] = [text.slice(0, text.indexOf(page.url)), text.slice(text.indexOf(page.url) + page.url.length)];
  const cut = a.lastIndexOf("\n") + 1, before = a.slice(0, cut), line = a.slice(cut).trim();
  /* "The photos and the video: " only says what the link is: the button says it */
  const small = !!before.trim() && line.split(/\s+/).length <= 6 && /:$/.test(line);
  /* a chat message's button says what's behind it: "See the video" */
  if (page.kind === "chat" && small && line.length <= 21) page.button = line.slice(0, -1);
  const said = small ? "" : line.replace(/\s*[:,]$/, ".");
  const words = `${before}${said}${b}`.replace(/[ \t]+\n/g, "\n").trim();
  return words ? { words, page } : { words: "Open it here.", page };
}
